export const CLAVE_CONSENTIMIENTO_ANALITICA = 'corte-ideal-consentimiento-analitica-v1';

export type EventoEmbudo =
  | 'referral_visit'
  | 'account_created'
  | 'design_saved'
  | 'design_finalized'
  | 'submission_created'
  | 'submission_decision'
  | 'simulated_payment_confirmed'
  | 'simulated_payment_rejected';

declare global {
  interface Window {
    dataLayer?: IArguments[];
    gtag?: (...args: unknown[]) => void;
  }
}

export function obtenerConsentimientoAnalitica(
  almacenamiento: Pick<Storage, 'getItem'>,
): boolean {
  return almacenamiento.getItem(CLAVE_CONSENTIMIENTO_ANALITICA) === 'aceptado';
}

export function guardarConsentimientoAnalitica(
  almacenamiento: Pick<Storage, 'setItem'>,
  aceptado: boolean,
): void {
  almacenamiento.setItem(
    CLAVE_CONSENTIMIENTO_ANALITICA,
    aceptado ? 'aceptado' : 'rechazado',
  );
}

export function esIdGoogleAnalyticsValido(id: string): boolean {
  return /^G-[A-Z0-9]+$/i.test(id.trim());
}

export function crearParametrosEvento(
  fecha: Date,
  origen: string,
  ruta: string,
): { occurred_at: string; page_path: string; page_location: string } {
  const rutaSinParametros = ruta.split(/[?#]/, 1)[0] || '/';
  const pagePath = rutaSinParametros.startsWith('/') ? rutaSinParametros : '/';
  return {
    occurred_at: fecha.toISOString(),
    page_path: pagePath,
    page_location: `${origen}${pagePath}`,
  };
}
