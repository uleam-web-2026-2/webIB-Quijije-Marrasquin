export const CODIGO_CUPON_BIENVENIDA = 'BIENVENIDA10';

const claveCuponPromocional = 'corte-ideal-cupon-referido-v1';

export interface ResultadoCuponPromocional {
  codigo: string;
  persistido: boolean;
}

export function obtenerCuponPromocional(
  busqueda: string,
  almacenamiento: Pick<Storage, 'getItem' | 'setItem'>,
): ResultadoCuponPromocional {
  const parametros = new URLSearchParams(busqueda);
  const referidoDesdeTikTok = parametros.get('ref')?.toLowerCase() === 'tiktok';

  if (referidoDesdeTikTok) {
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
