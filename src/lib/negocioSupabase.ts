import type {
  Barberia,
  DisenoCorte,
  EnvioDiseno,
  EstadoEnvio,
  EstadoPago,
  Json,
  SolicitudBarberia,
} from '../tipos';
import { supabase } from './supabase';

export interface PerfilCliente {
  id_cliente: string;
  nombre: string;
}

export interface EnvioBarberia extends EnvioDiseno {
  disenos_corte: (Pick<
    DisenoCorte,
    | 'id_diseno'
    | 'id_cliente'
    | 'nombre_diseno'
    | 'id_estilo'
    | 'tipo_degradado'
    | 'longitud_superior'
    | 'textura'
    | 'diseno_lateral'
    | 'terminacion_nuca'
    | 'estilo_barba'
    | 'observaciones'
  > & {
    clientes: Pick<PerfilCliente, 'nombre'> | null;
  }) | null;
}

function esRegistro(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

function esJson(valor: unknown): valor is Json {
  if (
    valor === null ||
    typeof valor === 'string' ||
    typeof valor === 'boolean' ||
    (typeof valor === 'number' && Number.isFinite(valor))
  ) {
    return true;
  }
  if (Array.isArray(valor)) return valor.every(esJson);
  return esRegistro(valor) && Object.values(valor).every(esJson);
}

function esPerfilCliente(valor: unknown): valor is PerfilCliente {
  return esRegistro(valor) &&
    typeof valor.id_cliente === 'string' &&
    typeof valor.nombre === 'string';
}

function esSolicitudBarberia(valor: unknown): valor is SolicitudBarberia {
  return esRegistro(valor) &&
    typeof valor.id_solicitud === 'string' &&
    typeof valor.usuario_id === 'string' &&
    typeof valor.nombre === 'string' &&
    typeof valor.ubicacion === 'string' &&
    typeof valor.descripcion === 'string' &&
    (valor.estado === 'pendiente' || valor.estado === 'aprobada' || valor.estado === 'rechazada') &&
    typeof valor.creada_en === 'string' &&
    (typeof valor.resuelta_en === 'string' || valor.resuelta_en === null) &&
    (typeof valor.resuelta_por === 'string' || valor.resuelta_por === null);
}

function esBarberia(valor: unknown): valor is Barberia {
  return esRegistro(valor) &&
    typeof valor.id_barberia === 'string' &&
    typeof valor.nombre === 'string' &&
    typeof valor.ubicacion === 'string' &&
    typeof valor.descripcion === 'string';
}

function esEstadoEnvio(valor: unknown): valor is EstadoEnvio {
  return valor === 'Recibido' || valor === 'Aceptado' || valor === 'Rechazado';
}

function esEstadoPago(valor: unknown): valor is EstadoPago {
  return valor === 'Pendiente' || valor === 'Pagado';
}

function esEnvioDiseno(valor: unknown): valor is EnvioDiseno {
  return esRegistro(valor) &&
    typeof valor.id_envio === 'string' &&
    typeof valor.id_diseno === 'string' &&
    typeof valor.id_barberia === 'string' &&
    typeof valor.fecha_envio === 'string' &&
    esEstadoEnvio(valor.estado_envio) &&
    (typeof valor.respuesta === 'string' || valor.respuesta === null) &&
    esJson(valor.copia_diseno) &&
    (typeof valor.costo_servicio === 'number' || valor.costo_servicio === null) &&
    esEstadoPago(valor.estado_pago) &&
    (typeof valor.monto_pagado === 'number' || valor.monto_pagado === null) &&
    (typeof valor.cupon_aplicado === 'string' || valor.cupon_aplicado === null) &&
    (typeof valor.referencia_pago === 'string' || valor.referencia_pago === null);
}

function primerResultadoRpc<T>(
  resultado: unknown,
  validar: (valor: unknown) => valor is T,
  mensaje: string,
): T | null {
  if (!Array.isArray(resultado)) {
    throw new Error('Supabase devolvió un resultado RPC con formato no válido.');
  }
  const primerResultado: unknown = resultado[0];
  if (primerResultado === undefined) return null;
  if (!validar(primerResultado)) throw new Error(mensaje);
  return primerResultado;
}

export async function obtenerPerfilCliente(): Promise<PerfilCliente | null> {
  const { data, error } = await supabase
    .rpc('hito3_obtener_mi_cliente');

  if (error) throw error;
  return primerResultadoRpc(
    data,
    esPerfilCliente,
    'Supabase devolvió un perfil de cliente con formato no válido.',
  );
}

export async function obtenerMiBarberia(): Promise<Barberia | null> {
  const { data, error } = await supabase
    .rpc('hito3_obtener_mi_barberia');

  if (error) throw error;
  return primerResultadoRpc(
    data,
    esBarberia,
    'Supabase devolvió un perfil de barbería con formato no válido.',
  );
}

export async function obtenerBarberiasDisponibles(): Promise<Barberia[]> {
  const { data, error } = await supabase
    .from('barberias')
    .select('id_barberia, nombre, ubicacion, descripcion')
    .order('nombre')
    .returns<Barberia[]>();

  if (error) throw error;
  return data;
}

export async function obtenerMiSolicitudBarberia(): Promise<SolicitudBarberia | null> {
  const { data, error } = await supabase
    .from('hito3_solicitudes_barberia')
    .select('id_solicitud, usuario_id, nombre, ubicacion, descripcion, estado, creada_en, resuelta_en, resuelta_por')
    .order('creada_en', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw error;
  if (data === null) return null;
  if (!esSolicitudBarberia(data)) {
    throw new Error('Supabase devolvió una solicitud de barbería con formato no válido.');
  }
  return data;
}

export async function solicitarAltaBarberia(
  nombre: string,
  ubicacion: string,
  descripcion: string,
): Promise<SolicitudBarberia> {
  const { data, error } = await supabase
    .rpc('hito3_solicitar_barberia', {
      p_nombre: nombre,
      p_ubicacion: ubicacion,
      p_descripcion: descripcion,
    });

  if (error) throw error;
  const solicitud = primerResultadoRpc(
    data,
    esSolicitudBarberia,
    'Supabase devolvió una solicitud de barbería con formato no válido.',
  );
  if (!solicitud) throw new Error('Supabase no devolvió la solicitud creada.');
  return solicitud;
}

export async function obtenerEnviosCliente(): Promise<EnvioDiseno[]> {
  const { data, error } = await supabase
    .from('envios_diseno')
    .select('id_envio, id_diseno, id_barberia, fecha_envio, estado_envio, respuesta, copia_diseno, costo_servicio, estado_pago, monto_pagado, cupon_aplicado, referencia_pago')
    .order('fecha_envio', { ascending: false })
    .returns<EnvioDiseno[]>();

  if (error) throw error;
  return data;
}

export async function obtenerEnviosBarberia(): Promise<EnvioBarberia[]> {
  const { data, error } = await supabase
    .from('envios_diseno')
    .select('id_envio, id_diseno, id_barberia, fecha_envio, estado_envio, respuesta, copia_diseno, costo_servicio, estado_pago, monto_pagado, cupon_aplicado, referencia_pago, disenos_corte!inner(id_diseno, id_cliente, nombre_diseno, id_estilo, tipo_degradado, longitud_superior, textura, diseno_lateral, terminacion_nuca, estilo_barba, observaciones, clientes(nombre))')
    .order('fecha_envio', { ascending: false })
    .returns<EnvioBarberia[]>();

  if (error) throw error;
  return data;
}

export async function enviarDisenoABarberia(
  idDiseno: string,
  idBarberia: string,
): Promise<EnvioDiseno> {
  const { data, error } = await supabase
    .rpc('hito3_enviar_diseno_a_barberia', {
      p_id_diseno: idDiseno,
      p_id_barberia: idBarberia,
    });

  if (error) throw error;
  const envio = primerResultadoRpc(
    data,
    esEnvioDiseno,
    'Supabase devolvió un envío con formato no válido.',
  );
  if (!envio) throw new Error('Supabase no devolvió el envío creado.');
  return envio;
}

export async function responderEnvioBarberia(
  idEnvio: string,
  decision: Extract<EstadoEnvio, 'Aceptado' | 'Rechazado'>,
): Promise<EnvioDiseno> {
  const { data, error } = await supabase
    .rpc('hito3_responder_envio', {
      p_id_envio: idEnvio,
      p_decision: decision,
    });

  if (error) throw error;
  const envio = primerResultadoRpc(
    data,
    esEnvioDiseno,
    'Supabase devolvió una respuesta de envío con formato no válido.',
  );
  if (!envio) throw new Error('Supabase no devolvió la respuesta del envío.');
  return envio;
}

export async function confirmarPagoSimulado(
  idEnvio: string,
  referencia: string,
  cupon: string | null,
): Promise<EnvioDiseno> {
  const { data, error } = await supabase
    .rpc('hito3_confirmar_pago_simulado', {
      p_id_envio: idEnvio,
      p_referencia_pago: referencia,
      p_cupon: cupon,
    });

  if (error) throw error;
  const envio = primerResultadoRpc(
    data,
    esEnvioDiseno,
    'Supabase devolvió un pago con formato no válido.',
  );
  if (!envio) throw new Error('Supabase no devolvió el envío con el pago confirmado.');
  return envio;
}
