import type { CamposDisenoCorte } from './consultasSupabase';
import type { DisenoCorte } from '../tipos';

interface OperacionesFinalizacion {
  crearBorrador(): Promise<DisenoCorte>;
  actualizar(
    diseno: DisenoCorte,
    campos: CamposDisenoCorte,
    nuevoEstado: 'Personalizado',
  ): Promise<DisenoCorte>;
  finalizar(
    diseno: DisenoCorte,
  ): Promise<Pick<DisenoCorte, 'id_diseno' | 'estado_diseno' | 'actualizado_en'>>;
}

const camposComparables: readonly (keyof CamposDisenoCorte)[] = [
  'id_estilo',
  'nombre_diseno',
  'tipo_degradado',
  'longitud_superior',
  'textura',
  'diseno_lateral',
  'terminacion_nuca',
  'estilo_barba',
  'observaciones',
];

function camposCoinciden(diseno: DisenoCorte, campos: CamposDisenoCorte): boolean {
  return camposComparables.every((campo) => diseno[campo] === campos[campo]);
}

export async function finalizarDisenoEnSupabase(
  disenoActual: DisenoCorte | null,
  campos: CamposDisenoCorte,
  operaciones: OperacionesFinalizacion,
): Promise<DisenoCorte> {
  let diseno = disenoActual ?? await operaciones.crearBorrador();

  if (diseno.estado_diseno === 'Finalizado') {
    throw new Error('Los diseños finalizados no se pueden modificar.');
  }

  if (
    diseno.estado_diseno === 'Borrador' ||
    (diseno.estado_diseno === 'Personalizado' && !camposCoinciden(diseno, campos))
  ) {
    diseno = await operaciones.actualizar(diseno, campos, 'Personalizado');
  }

  if (diseno.estado_diseno !== 'Personalizado') {
    throw new Error('El diseño no alcanzó el estado Personalizado requerido para finalizarse.');
  }

  const resultado = await operaciones.finalizar(diseno);
  if (
    resultado.id_diseno !== diseno.id_diseno ||
    resultado.estado_diseno !== 'Finalizado' ||
    !resultado.actualizado_en
  ) {
    throw new Error('Supabase no confirmó la finalización del diseño solicitado.');
  }

  return {
    ...diseno,
    estado_diseno: resultado.estado_diseno,
    actualizado_en: resultado.actualizado_en,
  };
}
