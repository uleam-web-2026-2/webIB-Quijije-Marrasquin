export const rutasNavegacion = [
  'inicio',
  'disenos',
  'formulario',
  'barberias',
  'envio',
  'panel-barberia',
  'acceso',
  'aviso-privacidad',
] as const;

export type RutaNavegacion = (typeof rutasNavegacion)[number];

export interface RutaResuelta {
  ruta: RutaNavegacion;
  detalleLocalId: string | null;
}

const rutasPorFragmento = new Map<string, RutaNavegacion>(
  rutasNavegacion.map((ruta) => [ruta, ruta]),
);

export function resolverRutaHash(hash: string): RutaResuelta {
  const fragmento = hash.startsWith('#') ? hash.slice(1) : hash;
  const coincidenciaDetalle = /^diseno\/([^/]+)$/.exec(fragmento);

  if (coincidenciaDetalle) {
    return { ruta: 'disenos', detalleLocalId: coincidenciaDetalle[1] };
  }

  return {
    ruta: rutasPorFragmento.get(fragmento) ?? 'inicio',
    detalleLocalId: null,
  };
}
