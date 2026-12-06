let cargaModuloPago: Promise<void> | null = null;

function obtenerUrlModulo(): URL {
  const direccion = import.meta.env.VITE_MODULO_PAGO_URL;
  if (!direccion) {
    throw new Error('Falta configurar VITE_MODULO_PAGO_URL para cargar el módulo de pago.');
  }

  let url: URL;
  try {
    url = new URL(direccion, window.location.href);
  } catch {
    throw new Error('VITE_MODULO_PAGO_URL no contiene una dirección válida.');
  }

  const esHttpLocal =
    url.protocol === 'http:' &&
    (url.hostname === 'localhost' || url.hostname === '127.0.0.1');
  if (url.protocol !== 'https:' && !esHttpLocal) {
    throw new Error('El módulo de pago debe servirse por HTTPS (HTTP solo se admite en desarrollo local).');
  }
  if (url.username || url.password) {
    throw new Error('La URL del módulo de pago no puede incluir credenciales.');
  }
  return url;
}

export async function cargarModuloPago(): Promise<void> {
  if (customElements.get('modulo-pago')) return;
  if (cargaModuloPago) return cargaModuloPago;

  cargaModuloPago = new Promise<void>((resolve, reject) => {
    let url: URL;
    try {
      url = obtenerUrlModulo();
    } catch (error) {
      reject(error);
      return;
    }

    const script = document.createElement('script');
    script.type = 'module';
    script.crossOrigin = 'anonymous';
    script.src = url.href;

    const temporizador = window.setTimeout(() => {
      script.remove();
      reject(new Error('El módulo de pago no respondió a tiempo.'));
    }, 15000);

    script.addEventListener('load', () => {
      if (customElements.get('modulo-pago')) {
        window.clearTimeout(temporizador);
        resolve();
        return;
      }

      void customElements.whenDefined('modulo-pago').then(() => {
        window.clearTimeout(temporizador);
        resolve();
      });
    }, { once: true });

    script.addEventListener('error', () => {
      window.clearTimeout(temporizador);
      script.remove();
      reject(new Error('No se pudo cargar el módulo de pago. Comprueba su URL y la configuración CORS.'));
    }, { once: true });

    document.head.append(script);
  }).catch((error: unknown) => {
    cargaModuloPago = null;
    throw error;
  });

  return cargaModuloPago;
}

export interface PagoCompletadoDetail {
  pedido: string;
  monto: number;
  moneda: 'USD';
  cupon: string | null;
  referencia: string;
}

export interface PagoRechazadoDetail {
  pedido: string;
  motivo:
    | 'tarjeta_rechazada'
    | 'tarjeta_no_permitida'
    | 'servicio_no_elegible'
    | 'monto_invalido';
}

export interface ModuloPagoElement extends HTMLElement {
  verificarConexion?: () => Promise<void>;
}

declare global {
  interface HTMLElementTagNameMap {
    'modulo-pago': ModuloPagoElement;
  }
}
