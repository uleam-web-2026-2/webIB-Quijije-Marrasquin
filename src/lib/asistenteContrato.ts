import {
  diseñosLaterales,
  estilosBarba,
  longitudesSuperiores,
  terminacionesNuca,
  texturas,
  tiposDegradado,
  type CaracteristicasDiseño,
} from './diseños.ts';

export interface PropuestaAsistente {
  estiloBase: string;
  tipoDegradado: string;
  longitudSuperior: string;
  textura: string;
  disenoLateral: string;
  terminacionNuca: string;
  estiloBarba: string;
  observaciones: string;
}

function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

export function validarPropuestaAsistente(
  valor: unknown,
  nombresEstilosBase: string[],
): PropuestaAsistente | null {
  if (!esObjeto(valor)) return null;
  const claves = [
    'estiloBase',
    'tipoDegradado',
    'longitudSuperior',
    'textura',
    'disenoLateral',
    'terminacionNuca',
    'estiloBarba',
    'observaciones',
  ];
  if (Object.keys(valor).length !== claves.length || claves.some((clave) => !Object.hasOwn(valor, clave))) {
    return null;
  }

  const opciones: Record<Exclude<keyof PropuestaAsistente, 'observaciones'>, readonly string[]> = {
    estiloBase: nombresEstilosBase,
    tipoDegradado: tiposDegradado,
    longitudSuperior: longitudesSuperiores,
    textura: texturas,
    disenoLateral: diseñosLaterales,
    terminacionNuca: terminacionesNuca,
    estiloBarba: estilosBarba,
  };
  for (const [campo, permitidos] of Object.entries(opciones)) {
    const dato = valor[campo];
    if (typeof dato !== 'string' || (dato !== '' && !permitidos.includes(dato))) return null;
  }

  if (
    typeof valor.observaciones !== 'string' ||
    valor.observaciones.length > 500 ||
    !Object.values(valor).some((dato) => typeof dato === 'string' && dato.trim().length > 0)
  ) {
    return null;
  }
  return valor as unknown as PropuestaAsistente;
}

export function aplicarPropuestaAsistente(
  formulario: CaracteristicasDiseño,
  propuesta: PropuestaAsistente,
): CaracteristicasDiseño {
  return {
    ...formulario,
    estiloBase: propuesta.estiloBase || formulario.estiloBase,
    tipoDegradado: propuesta.tipoDegradado || formulario.tipoDegradado,
    longitudSuperior: propuesta.longitudSuperior || formulario.longitudSuperior,
    textura: propuesta.textura || formulario.textura,
    diseñoLateral: propuesta.disenoLateral || formulario.diseñoLateral,
    terminacionNuca: propuesta.terminacionNuca || formulario.terminacionNuca,
    estiloBarba: propuesta.estiloBarba || formulario.estiloBarba,
    observaciones: propuesta.observaciones || formulario.observaciones,
  };
}
