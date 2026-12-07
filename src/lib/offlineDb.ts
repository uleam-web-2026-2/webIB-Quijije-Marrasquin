import type { CaracteristicasDiseño, DiseñoCorte } from './diseños';
import type { DisenoCorte } from '../tipos';

const databaseName = 'corte-ideal-offline';
const databaseVersion = 2;
const storeNames = {
  disenos: 'disenos',
  borradores: 'borradores',
  operaciones: 'operaciones',
  metadatos: 'metadatos',
} as const;

export type EstadoSincronizacionLocal =
  | 'local'
  | 'pendiente'
  | 'sincronizado'
  | 'error'
  | 'conflicto';

export interface DisenoOffline {
  clave: string;
  propietarioId: string | null;
  idDiseno: string;
  ambito: 'dispositivo' | 'usuario';
  diseno: DiseñoCorte | DisenoCorte | null;
  sincronizacion: EstadoSincronizacionLocal;
  actualizadoEn: string;
}

export interface BorradorOffline {
  clave: string;
  propietarioId: string;
  idDiseno: string | null;
  datos: CaracteristicasDiseño;
  actualizadoEn: string;
}

export type TipoOperacionOffline = 'crear' | 'actualizar';
export type EstadoOperacionOffline =
  | 'pendiente'
  | 'reintento'
  | 'error'
  | 'conflicto'
  | 'resuelto';

export interface DatosDisenoOffline {
  id_estilo: string | null;
  nombre_diseno: string;
  tipo_degradado: string | null;
  longitud_superior: string | null;
  textura: string | null;
  diseno_lateral: string | null;
  terminacion_nuca: string | null;
  estilo_barba: string | null;
  observaciones: string | null;
}

export interface OperacionOffline {
  idOperacion: string;
  propietarioId: string;
  tipo: TipoOperacionOffline;
  idDiseno: string;
  datos: DatosDisenoOffline;
  versionEsperada: string | null;
  estado: EstadoOperacionOffline;
  creadaEn: string;
  intentos: number;
  intentada: boolean;
  reintentarEn: string | null;
  mensajeError: string | null;
  disenoRemoto: DisenoCorte | null;
}

export interface PerfilOffline {
  propietarioId: string;
  rol: 'cliente' | 'barberia';
  nombre: string;
  idCliente: string | null;
  idBarberia: string | null;
  actualizadoEn: string;
}

interface MetadatoOffline {
  clave: string;
  propietarioId: string | null;
  valor: unknown;
  actualizadoEn: string;
}

interface CandadoSincronizacion extends MetadatoOffline {
  valor: { token: string; venceEn: number };
}

function copiarDisenoLocal(diseno: DiseñoCorte): DiseñoCorte {
  return {
    id: diseno.id,
    cliente: diseno.cliente,
    nombreDiseño: diseno.nombreDiseño,
    estiloBase: diseno.estiloBase,
    tipoDegradado: diseno.tipoDegradado,
    longitudSuperior: diseno.longitudSuperior,
    textura: diseno.textura,
    diseñoLateral: diseno.diseñoLateral,
    terminacionNuca: diseno.terminacionNuca,
    estiloBarba: diseno.estiloBarba,
    observaciones: diseno.observaciones,
    estado: diseno.estado,
    creadoEn: diseno.creadoEn,
    actualizadoEn: diseno.actualizadoEn,
  };
}

const camposDisenoLocal: readonly (keyof DiseñoCorte)[] = [
  'id',
  'cliente',
  'nombreDiseño',
  'estiloBase',
  'tipoDegradado',
  'longitudSuperior',
  'textura',
  'diseñoLateral',
  'terminacionNuca',
  'estiloBarba',
  'observaciones',
  'estado',
  'creadoEn',
  'actualizadoEn',
];

export function sonDisenosLocalesEquivalentes(
  esperado: DiseñoCorte,
  recuperado: unknown,
): boolean {
  if (typeof recuperado !== 'object' || recuperado === null) return false;
  const campos = recuperado as Record<string, unknown>;
  return camposDisenoLocal.every((campo) => campos[campo] === esperado[campo]);
}

function transaccion<T>(
  nombres: string | string[],
  modo: IDBTransactionMode,
  ejecutar: (transaction: IDBTransaction, resolver: (valor: T) => void) => void,
): Promise<T> {
  return abrirBase().then((database) => new Promise<T>((resolve, reject) => {
    const transaction = database.transaction(nombres, modo);
    let valor: T;
    let tieneValor = false;
    transaction.oncomplete = () => {
      if (tieneValor) resolve(valor);
      else reject(new Error('IndexedDB finalizó sin devolver un resultado.'));
    };
    transaction.onerror = () => reject(
      transaction.error ?? new Error('La transacción de IndexedDB falló.'),
    );
    transaction.onabort = () => reject(
      transaction.error ?? new Error('La transacción de IndexedDB fue cancelada.'),
    );
    try {
      ejecutar(transaction, (resultado) => {
        valor = resultado;
        tieneValor = true;
      });
    } catch (error) {
      transaction.abort();
      reject(error);
    }
  }));
}

let baseAbierta: Promise<IDBDatabase> | null = null;

function abrirBase(): Promise<IDBDatabase> {
  if (!('indexedDB' in globalThis)) {
    return Promise.reject(new Error('Este navegador no permite almacenamiento IndexedDB.'));
  }
  if (baseAbierta) return baseAbierta;

  baseAbierta = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(databaseName, databaseVersion);
    request.onupgradeneeded = (event) => {
      const database = request.result;
      const asegurarStore = (
        nombre: string,
        keyPath: string,
        indices: Record<string, string>,
      ): IDBObjectStore => {
        const store = database.objectStoreNames.contains(nombre)
          ? request.transaction?.objectStore(nombre)
          : database.createObjectStore(nombre, { keyPath });
        if (!store) throw new Error(`No se pudo actualizar el almacén ${nombre}.`);
        for (const [indice, ruta] of Object.entries(indices)) {
          if (!store.indexNames.contains(indice)) store.createIndex(indice, ruta);
        }
        return store;
      };

      asegurarStore(storeNames.disenos, 'clave', {
        propietarioId: 'propietarioId',
        ambito: 'ambito',
        idDiseno: 'idDiseno',
      });
      asegurarStore(storeNames.borradores, 'clave', {
        propietarioId: 'propietarioId',
        idDiseno: 'idDiseno',
      });
      const operaciones = asegurarStore(storeNames.operaciones, 'idOperacion', {
        propietarioId: 'propietarioId',
        idDiseno: 'idDiseno',
        estado: 'estado',
        creadaEn: 'creadaEn',
      });
      asegurarStore(storeNames.metadatos, 'clave', { propietarioId: 'propietarioId' });

      if (event.oldVersion < 2) {
        const cursorRequest = operaciones.openCursor();
        cursorRequest.onsuccess = () => {
          const cursor = cursorRequest.result;
          if (!cursor) return;
          const valor = cursor.value as Partial<OperacionOffline>;
          if (typeof valor.intentada !== 'boolean') {
            cursor.update({
              ...valor,
              intentada: (valor.intentos ?? 0) > 0,
            });
          }
          cursor.continue();
        };
      }
    };
    request.onsuccess = () => {
      const database = request.result;
      database.onversionchange = () => {
        database.close();
        baseAbierta = null;
      };
      resolve(database);
    };
    request.onerror = () => {
      baseAbierta = null;
      reject(request.error ?? new Error('No se pudo abrir la base IndexedDB.'));
    };
    request.onblocked = () => {
      baseAbierta = null;
      reject(new Error('IndexedDB está bloqueada por otra pestaña. Cierra pestañas antiguas e inténtalo de nuevo.'));
    };
  });
  return baseAbierta;
}

export function guardarDisenosLocalesEnIndexedDb(
  disenos: DiseñoCorte[],
): Promise<void> {
  const actualizadoEn = new Date().toISOString();
  return transaccion(storeNames.disenos, 'readwrite', (transaction, resolver) => {
    const store = transaction.objectStore(storeNames.disenos);
    for (const diseno of disenos) {
      store.put({
        clave: `dispositivo:${diseno.id}`,
        propietarioId: null,
        idDiseno: diseno.id,
        ambito: 'dispositivo',
        diseno: copiarDisenoLocal(diseno),
        sincronizacion: 'local',
        actualizadoEn,
      } satisfies DisenoOffline);
    }
    resolver(undefined);
  });
}

export async function verificarMigracionDisenosLocales(
  disenos: DiseñoCorte[],
): Promise<number> {
  await guardarDisenosLocalesEnIndexedDb(disenos);
  const registros = await obtenerDisenosLocalesDelDispositivo();
  const guardados = new Map(registros.map((registro) => [registro.idDiseno, registro.diseno]));
  const verificados = disenos.every((diseno) => {
    const recuperado = guardados.get(diseno.id);
    return sonDisenosLocalesEquivalentes(diseno, recuperado);
  });
  if (!verificados) {
    throw new Error('La migración local no pudo verificar todos los diseños; localStorage se conservó intacto.');
  }
  return disenos.length;
}

export function obtenerDisenosLocalesDelDispositivo(): Promise<DisenoOffline[]> {
  return transaccion(storeNames.disenos, 'readonly', (transaction, resolver) => {
    const request = transaction.objectStore(storeNames.disenos)
      .index('ambito')
      .getAll('dispositivo');
    request.onsuccess = () => resolver(request.result as DisenoOffline[]);
  });
}

export function guardarDisenosRemotosEnIndexedDb(
  propietarioId: string,
  disenos: DisenoCorte[],
): Promise<void> {
  const actualizadoEn = new Date().toISOString();
  return transaccion(storeNames.disenos, 'readwrite', (transaction, resolver) => {
    const store = transaction.objectStore(storeNames.disenos);
    const request = store.index('propietarioId').getAll(propietarioId);
    request.onsuccess = () => {
      const conservados = new Set(
        (request.result as DisenoOffline[])
          .filter((registro) => registro.sincronizacion !== 'sincronizado')
          .map((registro) => registro.idDiseno),
      );
      for (const diseno of disenos) {
        if (conservados.has(diseno.id_diseno)) continue;
        store.put({
          clave: `usuario:${propietarioId}:${diseno.id_diseno}`,
          propietarioId,
          idDiseno: diseno.id_diseno,
          ambito: 'usuario',
          diseno,
          sincronizacion: 'sincronizado',
          actualizadoEn,
        } satisfies DisenoOffline);
      }
      resolver(undefined);
    };
  });
}

export function guardarDisenoRemotoEnIndexedDb(
  propietarioId: string,
  diseno: DisenoCorte,
  sincronizacion: EstadoSincronizacionLocal,
): Promise<void> {
  const registro: DisenoOffline = {
    clave: `usuario:${propietarioId}:${diseno.id_diseno}`,
    propietarioId,
    idDiseno: diseno.id_diseno,
    ambito: 'usuario',
    diseno,
    sincronizacion,
    actualizadoEn: new Date().toISOString(),
  };
  return transaccion(storeNames.disenos, 'readwrite', (transaction, resolver) => {
    transaction.objectStore(storeNames.disenos).put(registro);
    resolver(undefined);
  });
}

export function actualizarEstadoDisenoOffline(
  propietarioId: string,
  idDiseno: string,
  sincronizacion: EstadoSincronizacionLocal,
): Promise<void> {
  const clave = `usuario:${propietarioId}:${idDiseno}`;
  return transaccion(storeNames.disenos, 'readwrite', (transaction, resolver) => {
    const store = transaction.objectStore(storeNames.disenos);
    const request = store.get(clave);
    request.onsuccess = () => {
      const registro = request.result as DisenoOffline | undefined;
      if (registro?.propietarioId === propietarioId) {
        store.put({
          ...registro,
          sincronizacion,
          actualizadoEn: new Date().toISOString(),
        } satisfies DisenoOffline);
      }
      resolver(undefined);
    };
  });
}

export function obtenerDisenosRemotosDeIndexedDb(
  propietarioId: string,
): Promise<DisenoOffline[]> {
  return transaccion(storeNames.disenos, 'readonly', (transaction, resolver) => {
    const request = transaction.objectStore(storeNames.disenos)
      .index('propietarioId')
      .getAll(propietarioId);
    request.onsuccess = () => resolver(request.result as DisenoOffline[]);
  });
}

export function guardarBorradorOffline(
  propietarioId: string,
  idDiseno: string | null,
  datos: CaracteristicasDiseño,
): Promise<void> {
  const borrador: BorradorOffline = {
    clave: `${propietarioId}:${idDiseno ?? 'nuevo'}`,
    propietarioId,
    idDiseno,
    datos,
    actualizadoEn: new Date().toISOString(),
  };
  return transaccion(storeNames.borradores, 'readwrite', (transaction, resolver) => {
    transaction.objectStore(storeNames.borradores).put(borrador);
    resolver(undefined);
  });
}

export function obtenerBorradorOffline(
  propietarioId: string,
  idDiseno: string | null,
): Promise<BorradorOffline | null> {
  return transaccion(storeNames.borradores, 'readonly', (transaction, resolver) => {
    const request = transaction.objectStore(storeNames.borradores)
      .get(`${propietarioId}:${idDiseno ?? 'nuevo'}`);
    request.onsuccess = () => resolver((request.result as BorradorOffline | undefined) ?? null);
  });
}

export function quitarBorradorOffline(
  propietarioId: string,
  idDiseno: string | null,
): Promise<void> {
  return transaccion(storeNames.borradores, 'readwrite', (transaction, resolver) => {
    transaction.objectStore(storeNames.borradores)
      .delete(`${propietarioId}:${idDiseno ?? 'nuevo'}`);
    resolver(undefined);
  });
}

export function encolarOperacionOffline(
  operacion: OperacionOffline,
  disenoOptimista: DisenoCorte,
  reaplicarConflictoId: string | null = null,
): Promise<OperacionOffline | null> {
  return transaccion(
    [storeNames.operaciones, storeNames.disenos],
    'readwrite',
    (transaction, resolver) => {
      const operacionesStore = transaction.objectStore(storeNames.operaciones);
      const request = operacionesStore.index('propietarioId').getAll(operacion.propietarioId);
      request.onsuccess = () => {
        const operaciones = request.result as OperacionOffline[];
        const mismas = operaciones.filter((item) => item.idDiseno === operacion.idDiseno);
        const activa = mismas.find((item) =>
          item.estado === 'pendiente' || item.estado === 'reintento' || item.estado === 'error',
        );
        const conflicto = mismas.find((item) => item.estado === 'conflicto');
        let operacionPersistida = operacion;

        if (
          conflicto &&
          (reaplicarConflictoId !== conflicto.idOperacion || activa)
        ) {
          resolver(null);
          return;
        }
        if (reaplicarConflictoId && !conflicto) {
          resolver(null);
          return;
        }

        if (activa) {
          if (
            activa.estado !== 'pendiente' ||
            activa.intentada ||
            activa.tipo === 'crear' && operacion.tipo !== 'actualizar'
          ) {
            resolver(null);
            return;
          }
          operacionPersistida = {
            ...activa,
            datos: operacion.datos,
          };
        }

        operacionesStore.put(operacionPersistida);
        if (conflicto && conflicto.idOperacion !== operacionPersistida.idOperacion) {
          operacionesStore.put({
            ...conflicto,
            estado: 'resuelto',
            mensajeError: 'Conflicto resuelto al crear una operación nueva sobre la versión remota.',
          } satisfies OperacionOffline);
        }
        transaction.objectStore(storeNames.disenos).put({
          clave: `usuario:${operacionPersistida.propietarioId}:${operacionPersistida.idDiseno}`,
          propietarioId: operacionPersistida.propietarioId,
          idDiseno: operacionPersistida.idDiseno,
          ambito: 'usuario',
          diseno: disenoOptimista,
          sincronizacion: 'pendiente',
          actualizadoEn: new Date().toISOString(),
        } satisfies DisenoOffline);
        resolver(operacionPersistida);
      };
    },
  );
}

export function obtenerOperacionesOffline(
  propietarioId: string,
): Promise<OperacionOffline[]> {
  return transaccion(storeNames.operaciones, 'readonly', (transaction, resolver) => {
    const request = transaction.objectStore(storeNames.operaciones)
      .index('propietarioId')
      .getAll(propietarioId);
    request.onsuccess = () => {
      const operaciones = request.result as OperacionOffline[];
      resolver(operaciones.sort((a, b) => a.creadaEn.localeCompare(b.creadaEn)));
    };
  });
}

export function actualizarOperacionOffline(operacion: OperacionOffline): Promise<void> {
  return transaccion(storeNames.operaciones, 'readwrite', (transaction, resolver) => {
    transaction.objectStore(storeNames.operaciones).put(operacion);
    resolver(undefined);
  });
}

export function quitarOperacionOffline(
  idOperacion: string,
  propietarioId: string,
): Promise<boolean> {
  return transaccion(storeNames.operaciones, 'readwrite', (transaction, resolver) => {
    const store = transaction.objectStore(storeNames.operaciones);
    const request = store.get(idOperacion);
    request.onsuccess = () => {
      const operacion = request.result as OperacionOffline | undefined;
      if (!operacion) {
        resolver(true);
      } else if (operacion.propietarioId === propietarioId) {
        store.delete(idOperacion);
        resolver(true);
      } else {
        resolver(false);
      }
    };
  });
}

export function guardarPerfilOffline(perfil: PerfilOffline): Promise<void> {
  const metadato: MetadatoOffline = {
    clave: `perfil:${perfil.propietarioId}`,
    propietarioId: perfil.propietarioId,
    valor: perfil,
    actualizadoEn: perfil.actualizadoEn,
  };
  return transaccion(storeNames.metadatos, 'readwrite', (transaction, resolver) => {
    transaction.objectStore(storeNames.metadatos).put(metadato);
    resolver(undefined);
  });
}

export function obtenerPerfilOffline(propietarioId: string): Promise<PerfilOffline | null> {
  return transaccion(storeNames.metadatos, 'readonly', (transaction, resolver) => {
    const request = transaction.objectStore(storeNames.metadatos)
      .get(`perfil:${propietarioId}`);
    request.onsuccess = () => {
      const valor = (request.result as MetadatoOffline | undefined)?.valor;
      if (
        typeof valor === 'object' &&
        valor !== null &&
        'propietarioId' in valor &&
        valor.propietarioId === propietarioId &&
        'rol' in valor &&
        (valor.rol === 'cliente' || valor.rol === 'barberia') &&
        'nombre' in valor &&
        typeof valor.nombre === 'string' &&
        'idCliente' in valor &&
        (typeof valor.idCliente === 'string' || valor.idCliente === null) &&
        'idBarberia' in valor &&
        (typeof valor.idBarberia === 'string' || valor.idBarberia === null) &&
        'actualizadoEn' in valor &&
        typeof valor.actualizadoEn === 'string'
      ) {
        resolver(valor as PerfilOffline);
      } else {
        resolver(null);
      }
    };
  });
}

export function guardarMetadatoCatalogo(
  clave: string,
  valor: unknown,
  actualizadoEn: string,
): Promise<void> {
  return transaccion(storeNames.metadatos, 'readwrite', (transaction, resolver) => {
    transaction.objectStore(storeNames.metadatos).put({
      clave: `publico:${clave}`,
      propietarioId: null,
      valor,
      actualizadoEn,
    } satisfies MetadatoOffline);
    resolver(undefined);
  });
}

export function obtenerMetadatoCatalogo<T>(clave: string): Promise<{
  valor: T;
  actualizadoEn: string;
} | null> {
  return transaccion(storeNames.metadatos, 'readonly', (transaction, resolver) => {
    const request = transaction.objectStore(storeNames.metadatos)
      .get(`publico:${clave}`);
    request.onsuccess = () => {
      const metadato = request.result as MetadatoOffline | undefined;
      resolver(metadato
        ? { valor: metadato.valor as T, actualizadoEn: metadato.actualizadoEn }
        : null);
    };
  });
}

export async function adquirirCandadoSincronizacion(
  propietarioId: string,
  token: string,
  duracionMs: number,
): Promise<boolean> {
  return transaccion(storeNames.metadatos, 'readwrite', (transaction, resolver) => {
    const store = transaction.objectStore(storeNames.metadatos);
    const clave = `candado-sincronizacion:${propietarioId}`;
    const request = store.get(clave);
    request.onsuccess = () => {
      const actual = request.result as CandadoSincronizacion | undefined;
      if (actual && actual.valor.venceEn > Date.now()) {
        resolver(false);
        return;
      }
      store.put({
        clave,
        propietarioId,
        actualizadoEn: new Date().toISOString(),
        valor: { token, venceEn: Date.now() + duracionMs },
      } satisfies CandadoSincronizacion);
      resolver(true);
    };
  });
}

export function liberarCandadoSincronizacion(
  propietarioId: string,
  token: string,
): Promise<void> {
  return transaccion(storeNames.metadatos, 'readwrite', (transaction, resolver) => {
    const store = transaction.objectStore(storeNames.metadatos);
    const clave = `candado-sincronizacion:${propietarioId}`;
    const request = store.get(clave);
    request.onsuccess = () => {
      const actual = request.result as CandadoSincronizacion | undefined;
      if (actual?.valor.token === token) store.delete(clave);
      resolver(undefined);
    };
  });
}
