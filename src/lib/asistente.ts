import { supabase } from './supabase';

export interface SolicitudAsistente {
  modalidad: 'texto' | 'fotografia' | 'audio';
  texto: string;
  archivo?: {
    mimeType: string;
    dataBase64: string;
  };
}

export async function solicitarPropuestaAsistente(
  solicitud: SolicitudAsistente,
): Promise<unknown> {
  const { data, error } = await supabase.functions.invoke<unknown>('asistente', {
    body: solicitud,
    timeout: 140_000,
  });
  if (error) {
    throw new Error('El asistente no está disponible en este momento.');
  }
  if (typeof data !== 'object' || data === null || !('propuesta' in data)) {
    throw new Error('El asistente devolvió una respuesta no válida.');
  }
  return data.propuesta;
}
