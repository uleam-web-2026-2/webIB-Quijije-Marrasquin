export const CODIGO_CUPON_BIENVENIDA = 'BIENVENIDA10';

const claveCuponPromocional = 'corte-ideal-cupon-referido-v1';
const claveAtribucionAdquisicion = 'corte-ideal-atribucion-adquisicion-v1';

export type OrigenAtribucion = 'tiktok' | 'prueba' | 'directo' | 'otro' | 'no_disponible';

export interface ResultadoCuponPromocional {
  codigo: string;
  persistido: boolean;
}

export interface AtribucionAdquisicion {
  origen: OrigenAtribucion;
  fechaLlegada: string;
  persistido: boolean;
}

function origenDeReferencia(valor: string | null): OrigenAtribucion | null {
  const normalizado = valor?.trim().toLowerCase();
  if (!normalizado) return null;
  if (normalizado === 'tiktok' || normalizado === 'prueba' || normalizado === 'directo') {
    return normalizado;
  }
  return 'otro';
}

function esOrigenAtribucion(valor: unknown): valor is OrigenAtribucion {
  return valor === 'tiktok' ||
    valor === 'prueba' ||
    valor === 'directo' ||
    valor === 'otro' ||
    valor === 'no_disponible';
}

function esAtribucionAlmacenada(
  valor: unknown,
): valor is Pick<AtribucionAdquisicion, 'origen' | 'fechaLlegada'> {
  if (typeof valor !== 'object' || valor === null) return false;
  const registro = valor as Record<string, unknown>;
  return esOrigenAtribucion(registro.origen) &&
    typeof registro.fechaLlegada === 'string' &&
    Number.isFinite(Date.parse(registro.fechaLlegada));
}

export function obtenerAtribucionAdquisicion(
  busqueda: string,
  almacenamiento: Pick<Storage, 'getItem' | 'setItem'>,
  ahora: Date = new Date(),
): AtribucionAdquisicion {
  const parametros = new URLSearchParams(busqueda);
  const origenReferido = origenDeReferencia(parametros.get('ref'));
  if (origenReferido) {
    const atribucion = {
      origen: origenReferido,
      fechaLlegada: ahora.toISOString(),
    };
    try {
      almacenamiento.setItem(claveAtribucionAdquisicion, JSON.stringify(atribucion));
      return { ...atribucion, persistido: true };
    } catch {
      return { ...atribucion, persistido: false };
    }
  }

  try {
    const guardada = almacenamiento.getItem(claveAtribucionAdquisicion);
    if (guardada) {
      const valor: unknown = JSON.parse(guardada);
      if (esAtribucionAlmacenada(valor)) {
        return { ...valor, persistido: true };
      }
    }

    const atribucion = {
      origen: 'directo' as const,
      fechaLlegada: ahora.toISOString(),
    };
    almacenamiento.setItem(claveAtribucionAdquisicion, JSON.stringify(atribucion));
    return { ...atribucion, persistido: true };
  } catch {
    return {
      origen: 'directo',
      fechaLlegada: ahora.toISOString(),
      persistido: false,
    };
  }
}

export function obtenerCuponPromocional(
  busqueda: string,
  almacenamiento: Pick<Storage, 'getItem' | 'setItem'>,
): ResultadoCuponPromocional {
  const parametros = new URLSearchParams(busqueda);
  const referidoConCupon = ['tiktok', 'prueba'].includes(
    parametros.get('ref')?.trim().toLowerCase() ?? '',
  );

  if (referidoConCupon) {
    try {
      almacenamiento.setItem(claveCuponPromocional, CODIGO_CUPON_BIENVENIDA);
      return { codigo: CODIGO_CUPON_BIENVENIDA, persistido: true };
    } catch {
      return { codigo: CODIGO_CUPON_BIENVENIDA, persistido: false };
    }
  }

  try {
    const guardado = almacenamiento.getItem(claveCuponPromocional);
    return {
      codigo: guardado === CODIGO_CUPON_BIENVENIDA ? guardado : '',
      persistido: true,
    };
  } catch {
    return { codigo: '', persistido: false };
  }
}
