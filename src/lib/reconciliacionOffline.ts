import type { DisenoCorte } from '../tipos';
import type { OperacionOffline } from './offlineDb';

export type ResultadoReconciliacionOffline =
  | 'sin-cambio'
  | 'sincronizado'
  | 'conflicto';

export function clasificarResultadoAmbiguo(
  operacion: Pick<OperacionOffline, 'tipo' | 'versionEsperada' | 'datos'>,
  remoto: DisenoCorte | null,
): ResultadoReconciliacionOffline {
  if (!remoto) return 'sin-cambio';

  const coincideConLocal =
    remoto.id_estilo === operacion.datos.id_estilo &&
    remoto.nombre_diseno === operacion.datos.nombre_diseno &&
    remoto.tipo_degradado === operacion.datos.tipo_degradado &&
    remoto.longitud_superior === operacion.datos.longitud_superior &&
    remoto.textura === operacion.datos.textura &&
    remoto.diseno_lateral === operacion.datos.diseno_lateral &&
    remoto.terminacion_nuca === operacion.datos.terminacion_nuca &&
    remoto.estilo_barba === operacion.datos.estilo_barba &&
    remoto.observaciones === operacion.datos.observaciones;

  if (remoto.estado_diseno === 'Finalizado') {
    return coincideConLocal ? 'sincronizado' : 'conflicto';
  }

  const cambioVersion = operacion.tipo === 'crear' ||
    remoto.actualizado_en !== operacion.versionEsperada;
  if (!cambioVersion) return 'sin-cambio';

  return coincideConLocal ? 'sincronizado' : 'conflicto';
}
