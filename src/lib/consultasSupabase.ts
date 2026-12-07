import type { DisenoCorte, EstadoDiseno, EstiloBase } from '../tipos';
import { supabase, supabasePublishableKey, supabaseUrl } from './supabase';

const cacheEstilosNombre = 'corte-ideal-data-v1';
const cacheEstilosClave = '/__corte-ideal__/estilos-base-cache.json';

export interface ResultadoEstilosBase {
  estilos: EstiloBase[];
  desdeCache: boolean;
  actualizadoEn: string | null;
}

function esEstiloBase(valor: unknown): valor is EstiloBase {
  if (typeof valor !== 'object' || valor === null) return false;
  const estilo = valor as Record<string, unknown>;
  return typeof estilo.id_estilo === 'string' &&
    typeof estilo.nombre === 'string' &&
    typeof estilo.descripcion === 'string';
}

function esListaEstilosBase(valor: unknown): valor is EstiloBase[] {
  return Array.isArray(valor) && valor.every(esEstiloBase);
}

export interface DisenoConEstilo extends DisenoCorte {
  estilos_base: Pick<EstiloBase, 'id_estilo' | 'nombre' | 'descripcion'> | null;
}

export class EstadoDisenoConcurrentementeModificadoError extends Error {
  constructor() {
    super('El diseño pudo cambiar desde que se cargó. Recarga los datos antes de volver a intentarlo.');
    this.name = 'EstadoDisenoConcurrentementeModificadoError';
  }
}

export type NuevoDisenoCorte = Pick<
  DisenoCorte,
  | 'id_cliente'
  | 'id_estilo'
  | 'nombre_diseno'
  | 'tipo_degradado'
  | 'longitud_superior'
  | 'textura'
  | 'diseno_lateral'
  | 'terminacion_nuca'
  | 'estilo_barba'
  | 'observaciones'
  | 'estado_diseno'
> & Partial<Pick<DisenoCorte, 'id_diseno'>>;

export async function obtenerEstilosBase(): Promise<ResultadoEstilosBase> {
  const url = new URL('/rest/v1/estilos_base', `${supabaseUrl.replace(/\/+$/, '')}/`);
  url.searchParams.set('select', '*');
  url.searchParams.set('order', 'nombre.asc');

  const response = await fetch(url, {
    headers: {
      apikey: supabasePublishableKey,
      Accept: 'application/json',
    },
  });
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new Error(`Supabase devolvió una respuesta no válida (${response.status}).`);
  }

  if (!response.ok) {
    const detail = typeof payload === 'object' && payload !== null &&
      'message' in payload && typeof payload.message === 'string'
      ? `: ${payload.message}`
      : '';
    throw new Error(`Supabase respondió ${response.status}${detail}`);
  }
  if (!esListaEstilosBase(payload)) {
    throw new Error('Supabase devolvió una lista de estilos con formato no válido.');
  }

  return {
    estilos: payload,
    desdeCache: response.headers.get('X-Corte-Ideal-Cache') === 'true',
    actualizadoEn: response.headers.get('X-Corte-Ideal-Cache-Updated-At'),
  };
}

export async function obtenerEstilosBaseAlmacenados(): Promise<{
  estilos: EstiloBase[];
  actualizadoEn: string | null;
} | null> {
  if (!('caches' in globalThis)) return null;

  const cache = await caches.open(cacheEstilosNombre);
  const response = await cache.match(new URL(cacheEstilosClave, window.location.origin));
  if (!response) return null;

  const guardado: unknown = await response.json();
  const registro = typeof guardado === 'object' && guardado !== null
    ? guardado as Record<string, unknown>
    : null;
  const estilos = Array.isArray(guardado)
    ? guardado
    : registro?.data;
  if (!esListaEstilosBase(estilos) || estilos.length === 0) return null;

  const actualizadoEn = registro && typeof registro.fetchedAt === 'string'
    ? registro.fetchedAt
    : response.headers.get('X-Corte-Ideal-Cache-Updated-At');
  return { estilos, actualizadoEn };
}

export async function crearDisenoCorte(
  diseno: NuevoDisenoCorte,
): Promise<DisenoCorte> {
  const { data, error } = await supabase
    .from('disenos_corte')
    .insert(diseno)
    .select('*')
    .returns<DisenoCorte[]>()
    .single();

  if (error) {
    throw error;
  }

  return data;
}

export async function actualizarEstadoDisenoCorte(
  idDiseno: string,
  estadoEsperado: EstadoDiseno,
  versionEsperada: string,
  nuevoEstado: EstadoDiseno,
): Promise<Pick<DisenoCorte, 'id_diseno' | 'estado_diseno' | 'actualizado_en'>> {
  if (!idDiseno.trim()) {
    throw new Error('El identificador del diseño es obligatorio.');
  }
  const transicionValida =
    (estadoEsperado === 'Personalizado' && nuevoEstado === 'Finalizado');
  if (!transicionValida) {
    throw new Error('La única transición manual permitida es de Personalizado a Finalizado.');
  }

  const { data, error } = await supabase
    .from('disenos_corte')
    .update({ estado_diseno: nuevoEstado })
    .eq('id_diseno', idDiseno)
    .eq('estado_diseno', estadoEsperado)
    .eq('actualizado_en', versionEsperada)
    .select('id_diseno, estado_diseno, actualizado_en')
    .returns<Pick<DisenoCorte, 'id_diseno' | 'estado_diseno' | 'actualizado_en'>[]>()
    .maybeSingle();

  if (error) {
    throw error;
  }

  if (!data) {
    throw new EstadoDisenoConcurrentementeModificadoError();
  }

  if (
    data.id_diseno !== idDiseno ||
    data.estado_diseno !== nuevoEstado ||
    !data.actualizado_en
  ) {
    throw new Error('La fila devuelta por Supabase no coincide con la actualización solicitada.');
  }

  return data;
}

export type CamposDisenoCorte = Pick<
  DisenoCorte,
  | 'id_estilo'
  | 'nombre_diseno'
  | 'tipo_degradado'
  | 'longitud_superior'
  | 'textura'
  | 'diseno_lateral'
  | 'terminacion_nuca'
  | 'estilo_barba'
  | 'observaciones'
>;

export async function actualizarDisenoCorte(
  idDiseno: string,
  estadoEsperado: Extract<EstadoDiseno, 'Borrador' | 'Personalizado'>,
  versionEsperada: string,
  campos: CamposDisenoCorte,
  nuevoEstado: Extract<EstadoDiseno, 'Borrador' | 'Personalizado'>,
): Promise<DisenoCorte> {
  if (!idDiseno.trim()) {
    throw new Error('El identificador del diseño es obligatorio.');
  }
  if (
    estadoEsperado === 'Personalizado' &&
    nuevoEstado !== 'Personalizado'
  ) {
    throw new Error('Un diseño personalizado solo puede guardarse como Personalizado.');
  }

  const { data, error } = await supabase
    .from('disenos_corte')
    .update({ ...campos, estado_diseno: nuevoEstado })
    .eq('id_diseno', idDiseno)
    .eq('estado_diseno', estadoEsperado)
    .eq('actualizado_en', versionEsperada)
    .select('*')
    .returns<DisenoCorte[]>()
    .maybeSingle();

  if (error) throw error;
  if (!data) throw new EstadoDisenoConcurrentementeModificadoError();
  return data;
}

export async function obtenerDisenosAutorizados(): Promise<DisenoCorte[]> {
  const { data, error } = await supabase
    .from('disenos_corte')
    .select('*')
    .order('creado_en', { ascending: false })
    .returns<DisenoCorte[]>();

  if (error) {
    throw error;
  }

  return data;
}

export async function obtenerDisenoConEstiloPorId(
  idDiseno: string,
): Promise<DisenoConEstilo | null> {
  const { data, error } = await supabase
    .from('disenos_corte')
    .select('id_diseno, id_cliente, id_estilo, nombre_diseno, tipo_degradado, longitud_superior, textura, diseno_lateral, terminacion_nuca, estilo_barba, observaciones, estado_diseno, creado_en, actualizado_en, estilos_base(id_estilo, nombre, descripcion)')
    .eq('id_diseno', idDiseno)
    .returns<DisenoConEstilo[]>();

  if (error) {
    throw error;
  }

  return data[0] ?? null;
}
