import {
  adquirirCandadoSincronizacion,
  actualizarEstadoDisenoOffline,
  actualizarOperacionOffline,
  liberarCandadoSincronizacion,
  obtenerOperacionesOffline,
  quitarOperacionOffline,
  guardarDisenoRemotoEnIndexedDb,
  type OperacionOffline,
} from './offlineDb';
import { obtenerDisenoConEstiloPorId, type DisenoConEstilo } from './consultasSupabase';
import { supabase } from './supabase';
import type { DisenoCorte } from '../tipos';
import { clasificarResultadoAmbiguo } from './reconciliacionOffline';

const intentosMaximos = 5;
const duracionCandadoMs = 10 * 60 * 1000;
const sincronizacionesActivas = new Map<string, Promise<ResultadoSincronizacion>>();

export interface ResultadoSincronizacion {
  sincronizados: number;
  pendientes: number;
  errores: number;
  conflictos: number;
  requiereAutenticacion: boolean;
  sinConexion: boolean;
  mensaje: string;
}

interface ErrorSupabase {
  code?: string;
  status?: number;
  message?: string;
}

function obtenerError(error: unknown): ErrorSupabase {
  if (typeof error !== 'object' || error === null) return {};
  const valor = error as Record<string, unknown>;
  return {
    code: typeof valor.code === 'string' ? valor.code : undefined,
    status: typeof valor.status === 'number' ? valor.status : undefined,
    message: typeof valor.message === 'string' ? valor.message : undefined,
  };
}

function esConflicto(error: unknown): boolean {
  const detalle = obtenerError(error);
  return detalle.code === '40001' ||
    detalle.message?.toLowerCase().includes('cambió desde que se guardó localmente') === true;
}

function esTimeoutUpstream(error: unknown): boolean {
  const detalle = obtenerError(error);
  return detalle.status === 504 ||
    detalle.message?.toLowerCase().includes('upstream request timeout') === true;
}

function esErrorTemporal(error: unknown): boolean {
  const detalle = obtenerError(error);
  return esFalloDeConexion(error) ||
    detalle.status === 408 ||
    detalle.status === 429 ||
    (typeof detalle.status === 'number' && detalle.status >= 500) ||
    detalle.code === '57014';
}

function esFalloDeConexion(error: unknown): boolean {
  const detalle = obtenerError(error);
  const mensaje = detalle.message?.toLowerCase() ?? '';
  const nombre = typeof error === 'object' && error !== null && 'name' in error
    ? String(error.name)
    : '';
  return nombre === 'TypeError' ||
    detalle.status === 0 ||
    mensaje.includes('failed to fetch') ||
    mensaje.includes('network request failed') ||
    mensaje.includes('networkerror');
}

function esSesionRechazada(error: unknown): boolean {
  const detalle = obtenerError(error);
  const mensaje = detalle.message?.toLowerCase() ?? '';
  return detalle.status === 401 ||
    detalle.status === 403 ||
    detalle.code === '28000' ||
    detalle.code === '42501' ||
    mensaje.includes('invalid jwt') ||
    mensaje.includes('jwt expired') ||
    mensaje.includes('refresh token');
}

function esDisenoCorte(valor: unknown): valor is DisenoCorte {
  if (typeof valor !== 'object' || valor === null) return false;
  const diseno = valor as Record<string, unknown>;
  return typeof diseno.id_diseno === 'string' &&
    typeof diseno.id_cliente === 'string' &&
    (typeof diseno.id_estilo === 'string' || diseno.id_estilo === null) &&
    typeof diseno.nombre_diseno === 'string' &&
    (diseno.estado_diseno === 'Borrador' ||
      diseno.estado_diseno === 'Personalizado' ||
      diseno.estado_diseno === 'Finalizado') &&
    typeof diseno.creado_en === 'string' &&
    typeof diseno.actualizado_en === 'string';
}

function mensajeDeError(error: unknown): string {
  if (esSesionRechazada(error)) {
    return 'La sesión ya no es válida. Inicia sesión para sincronizar este diseño.';
  }
  if (esConflicto(error)) {
    return 'El diseño cambió en otra sesión. Tu copia local se conservó como conflicto.';
  }
  return 'No se pudo sincronizar el diseño. Revisa tu conexión o inténtalo de nuevo; los cambios locales se conservaron.';
}

async function buscarDisenoRemoto(idDiseno: string): Promise<DisenoCorte | null> {
  const remoto: DisenoConEstilo | null = await obtenerDisenoConEstiloPorId(idDiseno);
  if (!remoto) return null;
  const { estilos_base: _estilo, ...diseno } = remoto;
  return esDisenoCorte(diseno) ? diseno : null;
}

async function procesarOperacion(
  propietarioId: string,
  operacion: OperacionOffline,
): Promise<'sincronizado' | 'pendiente' | 'sin-conexion' | 'error' | 'conflicto' | 'autenticacion'> {
  let operacionPersistida = operacion;
  try {
    const { data: usuario, error: errorUsuario } = await supabase.auth.getUser();
    if (errorUsuario) {
      if (esSesionRechazada(errorUsuario)) return 'autenticacion';
      throw errorUsuario;
    }
    if (!usuario.user || usuario.user.id !== propietarioId) return 'autenticacion';

    operacionPersistida = { ...operacion, intentada: true };
    await actualizarOperacionOffline(operacionPersistida);

    const remotoExistente = await buscarDisenoRemoto(operacionPersistida.idDiseno);
    if (remotoExistente?.estado_diseno === 'Finalizado') {
      const resultadoRemoto = clasificarResultadoAmbiguo(
        operacionPersistida,
        remotoExistente,
      );
      if (resultadoRemoto === 'sincronizado') {
        await guardarDisenoRemotoEnIndexedDb(
          propietarioId,
          remotoExistente,
          'sincronizado',
        );
        const eliminada = await quitarOperacionOffline(
          operacionPersistida.idOperacion,
          propietarioId,
        );
        if (!eliminada) {
          throw new Error('No se pudo completar la sincronización local.');
        }
        return 'sincronizado';
      }

      await actualizarOperacionOffline({
        ...operacionPersistida,
        estado: 'conflicto',
        mensajeError: 'El diseño ya está finalizado. No se modificó y se conservó la copia local.',
        disenoRemoto: remotoExistente,
      });
      await actualizarEstadoDisenoOffline(
        propietarioId,
        operacionPersistida.idDiseno,
        'conflicto',
      );
      return 'conflicto';
    }

    const { data, error } = await supabase.rpc('hito3_sincronizar_diseno', {
      p_usuario_id: propietarioId,
      p_id_operacion: operacionPersistida.idOperacion,
      p_id_diseno: operacionPersistida.idDiseno,
      p_tipo_operacion: operacionPersistida.tipo,
      p_version_esperada: operacionPersistida.versionEsperada,
      p_datos: operacionPersistida.datos,
    }).returns<DisenoCorte[]>();

    if (error) throw error;
    const diseno = Array.isArray(data) ? data[0] : null;
    if (!esDisenoCorte(diseno) || diseno.id_diseno !== operacionPersistida.idDiseno) {
      throw new Error('Supabase no confirmó el diseño esperado.');
    }

    await guardarDisenoRemotoEnIndexedDb(propietarioId, diseno, 'sincronizado');
    const eliminada = await quitarOperacionOffline(operacionPersistida.idOperacion, propietarioId);
    if (!eliminada) {
      throw new Error('Supabase confirmó el diseño, pero la operación local pertenece a otra cuenta y no se eliminó.');
    }
    return 'sincronizado';
  } catch (error) {
    if (esSesionRechazada(error)) return 'autenticacion';

    const conflictoExplicito = esConflicto(error);
    let disenoRemoto: DisenoCorte | null = null;
    let errorLecturaRemota = '';
    if (conflictoExplicito || esTimeoutUpstream(error)) {
      try {
        disenoRemoto = await buscarDisenoRemoto(operacionPersistida.idDiseno);
      } catch {
        errorLecturaRemota = ' No se pudo recuperar la versión remota.';
      }

      const resultadoRemoto = clasificarResultadoAmbiguo(operacionPersistida, disenoRemoto);
      if (resultadoRemoto === 'sincronizado' && disenoRemoto) {
        await guardarDisenoRemotoEnIndexedDb(propietarioId, disenoRemoto, 'sincronizado');
        const eliminada = await quitarOperacionOffline(
          operacionPersistida.idOperacion,
          propietarioId,
        );
        if (!eliminada) {
          throw new Error('Supabase confirmó el diseño, pero la operación local pertenece a otra cuenta y no se eliminó.');
        }
        return 'sincronizado';
      }

      if (conflictoExplicito || resultadoRemoto === 'conflicto') {
        await actualizarOperacionOffline({
          ...operacionPersistida,
          estado: 'conflicto',
          mensajeError: `${mensajeDeError(error)}${errorLecturaRemota}`,
          disenoRemoto,
        });
        await actualizarEstadoDisenoOffline(propietarioId, operacionPersistida.idDiseno, 'conflicto');
        return 'conflicto';
      }
    }

    const intentos = operacionPersistida.intentos + 1;
    const temporal = esErrorTemporal(error);
    const reintentar = temporal && intentos < intentosMaximos;
    const demoraMs = Math.min(60_000 * (2 ** Math.max(0, intentos - 1)), 15 * 60_000);
    const siguiente: OperacionOffline = {
      ...operacionPersistida,
      estado: reintentar ? 'reintento' : 'error',
      intentos,
      reintentarEn: reintentar ? new Date(Date.now() + demoraMs).toISOString() : null,
      mensajeError: `${mensajeDeError(error)}${errorLecturaRemota}`,
    };
    await actualizarOperacionOffline(siguiente);
    await actualizarEstadoDisenoOffline(propietarioId, operacionPersistida.idDiseno, 'error');
    return esFalloDeConexion(error)
      ? 'sin-conexion'
      : temporal
        ? 'pendiente'
        : 'error';
  }
}

async function sincronizarInterno(propietarioId: string): Promise<ResultadoSincronizacion> {
  const resultado: ResultadoSincronizacion = {
    sincronizados: 0,
    pendientes: 0,
    errores: 0,
    conflictos: 0,
    requiereAutenticacion: false,
    sinConexion: false,
    mensaje: '',
  };

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    resultado.sinConexion = true;
    resultado.pendientes = (await obtenerOperacionesOffline(propietarioId))
      .filter((operacion) => operacion.estado === 'pendiente' || operacion.estado === 'reintento')
      .length;
    resultado.mensaje = 'Sin conexión. Las operaciones siguen guardadas localmente.';
    return resultado;
  }

  const token = crypto.randomUUID();
  const candadoAdquirido = await adquirirCandadoSincronizacion(
    propietarioId,
    token,
    duracionCandadoMs,
  );
  if (!candadoAdquirido) {
    resultado.pendientes = (await obtenerOperacionesOffline(propietarioId)).length;
    resultado.mensaje = 'La sincronización ya está en curso en otra pestaña.';
    return resultado;
  }

  try {
    const { data: usuario, error } = await supabase.auth.getUser();
    if (error) {
      resultado.requiereAutenticacion = esSesionRechazada(error);
      resultado.sinConexion = esFalloDeConexion(error);
      resultado.pendientes = (await obtenerOperacionesOffline(propietarioId)).length;
      resultado.mensaje = resultado.requiereAutenticacion
        ? 'La sesión ya no es válida. Inicia sesión con la cuenta propietaria para sincronizar.'
        : resultado.sinConexion
          ? 'No se pudo comprobar la conexión con el servidor. La cola permanece sin cambios.'
          : 'No se pudo validar la sesión con el servidor. La cola permanece sin cambios.';
      return resultado;
    }
    if (!usuario.user || usuario.user.id !== propietarioId) {
      resultado.requiereAutenticacion = true;
      resultado.pendientes = (await obtenerOperacionesOffline(propietarioId)).length;
      resultado.mensaje = 'Inicia sesión con la cuenta propietaria para sincronizar los diseños pendientes.';
      return resultado;
    }

    const operaciones = await obtenerOperacionesOffline(propietarioId);
    for (const operacion of operaciones) {
      if (operacion.estado !== 'pendiente' && operacion.estado !== 'reintento') continue;
      if (operacion.reintentarEn && Date.parse(operacion.reintentarEn) > Date.now()) {
        resultado.pendientes += 1;
        continue;
      }

      const estado = await procesarOperacion(propietarioId, operacion);
      if (estado === 'sincronizado') resultado.sincronizados += 1;
      if (estado === 'pendiente') resultado.pendientes += 1;
      if (estado === 'sin-conexion') {
        resultado.sinConexion = true;
        resultado.pendientes += 1;
        break;
      }
      if (estado === 'error') resultado.errores += 1;
      if (estado === 'conflicto') resultado.conflictos += 1;
      if (estado === 'autenticacion') {
        resultado.requiereAutenticacion = true;
        resultado.pendientes += operaciones.length - resultado.sincronizados;
        break;
      }
    }

    const restantes = await obtenerOperacionesOffline(propietarioId);
    resultado.pendientes = restantes.filter(
      (operacion) => operacion.estado === 'pendiente' || operacion.estado === 'reintento',
    ).length;
    if (resultado.sinConexion) {
      resultado.mensaje = 'Sin conexión. Los cambios guardados en este dispositivo siguen pendientes.';
    } else if (resultado.requiereAutenticacion) {
      resultado.mensaje = 'La sesión ya no es válida. Inicia sesión con la cuenta propietaria para sincronizar.';
    } else if (resultado.sincronizados > 0) {
      resultado.mensaje = resultado.sincronizados === 1
        ? '1 diseño guardado y sincronizado.'
        : `${resultado.sincronizados} diseños guardados y sincronizados.`;
    } else if (resultado.conflictos > 0) {
      resultado.mensaje = 'Hay diseños en conflicto. Tu trabajo local se conservó y requiere resolución.';
    } else if (resultado.errores > 0) {
      resultado.mensaje = 'Algunas operaciones requieren atención antes de volver a sincronizarse.';
    } else if (resultado.pendientes > 0) {
      resultado.mensaje = 'Hay operaciones pendientes de sincronización.';
    } else {
      resultado.mensaje = 'No hay operaciones pendientes.';
    }
    return resultado;
  } finally {
    await liberarCandadoSincronizacion(propietarioId, token);
  }
}

export function sincronizarOperacionesOffline(
  propietarioId: string,
): Promise<ResultadoSincronizacion> {
  const actual = sincronizacionesActivas.get(propietarioId);
  if (actual) return actual;

  const sincronizacion = sincronizarInterno(propietarioId)
    .finally(() => sincronizacionesActivas.delete(propietarioId));
  sincronizacionesActivas.set(propietarioId, sincronizacion);
  return sincronizacion;
}

export async function reintentarOperacionOffline(
  idOperacion: string,
  propietarioId: string,
): Promise<void> {
  const operaciones = await obtenerOperacionesOffline(propietarioId);
  const operacion = operaciones.find((item) => item.idOperacion === idOperacion);
  if (!operacion || operacion.estado === 'conflicto') return;

  await actualizarOperacionOffline({
    ...operacion,
    estado: 'pendiente',
    intentos: 0,
    reintentarEn: null,
    mensajeError: null,
  });
}
