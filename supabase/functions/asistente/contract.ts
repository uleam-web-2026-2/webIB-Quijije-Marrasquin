export const opcionesAsistente = {
  tipoDegradado: ['Sin degradado', 'Bajo', 'Medio', 'Alto', 'Taper'],
  longitudSuperior: ['Muy corto', 'Corto', 'Medio', 'Largo'],
  textura: ['Lisa', 'Ondulada', 'Rizada', 'Afro'],
  disenoLateral: ['Sin diseño', 'Una línea', 'Dos líneas', 'Diseño personalizado'],
  terminacionNuca: ['Natural', 'Cuadrada', 'Redondeada', 'En V'],
  estiloBarba: ['Sin barba', 'Barba corta', 'Barba completa', 'Barba degradada'],
} as const;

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

export interface EntradaAsistente {
  modalidad: 'texto' | 'fotografia' | 'audio';
  texto: string;
  archivo?: {
    mimeType: string;
    dataBase64: string;
  };
}

const maxTexto = 2000;
const maxContextoMultimedia = 500;
const maxImagenBytes = 5 * 1024 * 1024;
const maxAudioBytes = 8 * 1024 * 1024;
const maxBase64Imagen = Math.ceil(maxImagenBytes / 3) * 4;
const maxBase64Audio = Math.ceil(maxAudioBytes / 3) * 4;
const clavesPropuesta = [
  'estiloBase',
  'tipoDegradado',
  'longitudSuperior',
  'textura',
  'disenoLateral',
  'terminacionNuca',
  'estiloBarba',
  'observaciones',
] as const;

const firmasImagen: Record<string, (bytes: Uint8Array) => boolean> = {
  'image/jpeg': (bytes) =>
    bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff,
  'image/png': (bytes) =>
    bytes.length >= 8 &&
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((byte, index) => bytes[index] === byte),
  'image/webp': (bytes) =>
    bytes.length >= 12 &&
    ascii(bytes, 0, 4) === 'RIFF' &&
    ascii(bytes, 8, 12) === 'WEBP',
};

const firmasAudio: Record<string, (bytes: Uint8Array) => boolean> = {
  'audio/mp3': (bytes) =>
    (bytes.length >= 3 && ascii(bytes, 0, 3) === 'ID3') ||
    (bytes.length >= 2 && bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0),
  'audio/mpeg': (bytes) =>
    (bytes.length >= 3 && ascii(bytes, 0, 3) === 'ID3') ||
    (bytes.length >= 2 && bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0),
  'audio/wav': (bytes) =>
    bytes.length >= 12 && ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 12) === 'WAVE',
  'audio/ogg': (bytes) => bytes.length >= 4 && ascii(bytes, 0, 4) === 'OggS',
  'audio/flac': (bytes) => bytes.length >= 4 && ascii(bytes, 0, 4) === 'fLaC',
  'audio/aac': (bytes) =>
    bytes.length >= 2 && bytes[0] === 0xff && (bytes[1] & 0xf6) === 0xf0,
};

function ascii(bytes: Uint8Array, start: number, end: number): string {
  return String.fromCharCode(...bytes.slice(start, end));
}

function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

function decodificarFirmaBase64(
  valor: unknown,
  maxBase64: number,
  maxBytes: number,
): Uint8Array | null {
  if (
    typeof valor !== 'string' ||
    valor.length === 0 ||
    valor.length > maxBase64 ||
    valor.length % 4 !== 0 ||
    !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(valor)
  ) {
    return null;
  }

  const padding = valor.endsWith('==') ? 2 : valor.endsWith('=') ? 1 : 0;
  const longitudDecodificada = (valor.length / 4) * 3 - padding;
  if (longitudDecodificada <= 0 || longitudDecodificada > maxBytes) return null;

  try {
    const binario = atob(valor.slice(0, 16));
    return Uint8Array.from(binario, (caracter) => caracter.charCodeAt(0));
  } catch {
    return null;
  }
}

export function validarEntradaAsistente(valor: unknown): EntradaAsistente | null {
  if (!esObjeto(valor)) return null;
  if (Object.keys(valor).some((clave) => !['modalidad', 'texto', 'archivo'].includes(clave))) return null;
  if (typeof valor.texto !== 'string') return null;

  if (valor.modalidad === 'texto') {
    if (Object.hasOwn(valor, 'archivo') || valor.texto.trim().length === 0 || valor.texto.length > maxTexto) {
      return null;
    }
    return { modalidad: 'texto', texto: valor.texto.trim() };
  }

  if (valor.modalidad !== 'fotografia' && valor.modalidad !== 'audio') return null;
  if (valor.texto.length > maxContextoMultimedia || !esObjeto(valor.archivo)) return null;
  if (
    Object.keys(valor.archivo).length !== 2 ||
    typeof valor.archivo.mimeType !== 'string' ||
    typeof valor.archivo.dataBase64 !== 'string'
  ) {
    return null;
  }

  const firmas = valor.modalidad === 'fotografia' ? firmasImagen : firmasAudio;
  const maxBytes = valor.modalidad === 'fotografia' ? maxImagenBytes : maxAudioBytes;
  const maxBase64 = valor.modalidad === 'fotografia' ? maxBase64Imagen : maxBase64Audio;
  const validarFirma = firmas[valor.archivo.mimeType];
  const bytes = decodificarFirmaBase64(valor.archivo.dataBase64, maxBase64, maxBytes);
  if (!validarFirma || !bytes || bytes.length === 0 || !validarFirma(bytes)) {
    return null;
  }

  return {
    modalidad: valor.modalidad,
    texto: valor.texto.trim(),
    archivo: {
      mimeType: valor.archivo.mimeType === 'audio/mpeg' ? 'audio/mp3' : valor.archivo.mimeType,
      dataBase64: valor.archivo.dataBase64,
    },
  };
}

export function crearEsquemaRespuesta(estilosBase: string[]): Record<string, unknown> {
  const cadena = (opciones: readonly string[], descripcion: string) => ({
    type: 'string',
    enum: ['', ...opciones],
    description: descripcion,
  });

  return {
    type: 'object',
    additionalProperties: false,
    properties: {
      estiloBase: cadena(estilosBase, 'Nombre exacto de un estilo base disponible o cadena vacía.'),
      tipoDegradado: cadena(opcionesAsistente.tipoDegradado, 'Tipo de degradado o cadena vacía.'),
      longitudSuperior: cadena(opcionesAsistente.longitudSuperior, 'Longitud superior o cadena vacía.'),
      textura: cadena(opcionesAsistente.textura, 'Textura del cabello o cadena vacía.'),
      disenoLateral: cadena(opcionesAsistente.disenoLateral, 'Diseño lateral o cadena vacía.'),
      terminacionNuca: cadena(opcionesAsistente.terminacionNuca, 'Terminación de nuca o cadena vacía.'),
      estiloBarba: cadena(opcionesAsistente.estiloBarba, 'Estilo de barba o cadena vacía.'),
      observaciones: {
        type: 'string',
        description: 'Observaciones breves en español o cadena vacía.',
      },
    },
    required: [...clavesPropuesta],
  };
}

export function validarPropuestaAsistente(
  valor: unknown,
  estilosBase: string[],
): PropuestaAsistente | null {
  if (!esObjeto(valor)) return null;
  if (
    Object.keys(valor).length !== clavesPropuesta.length ||
    clavesPropuesta.some((clave) => !Object.hasOwn(valor, clave))
  ) {
    return null;
  }

  const propuesta = valor as unknown as PropuestaAsistente;
  const opciones: Record<Exclude<keyof PropuestaAsistente, 'observaciones'>, readonly string[]> = {
    estiloBase: estilosBase,
    tipoDegradado: opcionesAsistente.tipoDegradado,
    longitudSuperior: opcionesAsistente.longitudSuperior,
    textura: opcionesAsistente.textura,
    disenoLateral: opcionesAsistente.disenoLateral,
    terminacionNuca: opcionesAsistente.terminacionNuca,
    estiloBarba: opcionesAsistente.estiloBarba,
  };

  for (const [campo, permitidos] of Object.entries(opciones)) {
    const dato = propuesta[campo as keyof typeof opciones];
    if (typeof dato !== 'string' || (dato !== '' && !permitidos.includes(dato))) return null;
  }
  if (
    typeof propuesta.observaciones !== 'string' ||
    propuesta.observaciones.length > 500 ||
    !Object.values(propuesta).some((dato) => dato.trim().length > 0)
  ) {
    return null;
  }

  return propuesta;
}
