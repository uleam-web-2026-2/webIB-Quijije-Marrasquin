import { LitElement, css, html } from 'lit';

const cuponBienvenida = 'BIENVENIDA10';
const tarjetaAprobada = '4242424242424242';
const tarjetaRechazada = '4000000000000002';

type EstadoPagoDemo = 'inicial' | 'procesando' | 'aprobado' | 'rechazado';
type MotivoRechazo =
  | 'tarjeta_rechazada'
  | 'tarjeta_no_permitida'
  | 'servicio_no_elegible'
  | 'monto_invalido';

interface PagoCompletadoDetail {
  pedido: string;
  monto: number;
  moneda: 'USD';
  cupon: string | null;
  referencia: string;
}

interface PagoRechazadoDetail {
  pedido: string;
  motivo: MotivoRechazo;
}

class ModuloPago extends LitElement {
  static properties = {
    monto: { type: Number, reflect: true },
    pedido: { type: String, reflect: true },
    cupon: { type: String, reflect: true },
    elegible: { type: Boolean, reflect: true },
    _numeroTarjeta: { state: true },
    _vencimiento: { state: true },
    _codigoSeguridad: { state: true },
    _estado: { state: true },
    _mensaje: { state: true },
    _errores: { state: true },
  };

  static styles = css`
    :host {
      display: block;
      color: #242424;
      font: inherit;
    }

    * {
      box-sizing: border-box;
    }

    form {
      display: grid;
      gap: 1rem;
      max-width: 38rem;
      padding: 1.25rem;
      border: 1px solid #d6d1c8;
      border-radius: 0.75rem;
      background: #fff;
    }

    h2,
    p {
      margin: 0;
    }

    h2 {
      font-size: 1.35rem;
    }

    .aviso {
      padding: 0.8rem;
      border-left: 4px solid #875a2b;
      background: #f5f0e9;
      font-weight: 600;
    }

    .resumen {
      display: grid;
      gap: 0.4rem;
      padding-bottom: 0.8rem;
      border-bottom: 1px solid #d6d1c8;
    }

    .total {
      font-size: 1.1rem;
      font-weight: 700;
    }

    .campo {
      display: grid;
      gap: 0.35rem;
    }

    label {
      font-weight: 600;
    }

    input {
      width: 100%;
      min-height: 2.75rem;
      padding: 0.55rem 0.7rem;
      border: 1px solid #716c64;
      border-radius: 0.35rem;
      color: inherit;
      background: #fff;
      font: inherit;
    }

    input[aria-invalid='true'] {
      border-color: #9b1c1c;
      border-width: 2px;
    }

    input:focus-visible,
    button:focus-visible {
      outline: 3px solid #245d74;
      outline-offset: 3px;
    }

    .ayuda,
    .error-campo {
      font-size: 0.9rem;
    }

    .error-campo {
      color: #7d1717;
      font-weight: 600;
    }

    button {
      min-height: 2.8rem;
      padding: 0.6rem 1rem;
      border: 0;
      border-radius: 0.4rem;
      color: #fff;
      background: #242424;
      font: inherit;
      font-weight: 700;
      cursor: pointer;
    }

    button:disabled {
      cursor: wait;
      opacity: 0.7;
    }

    .estado {
      min-height: 1.5rem;
      font-weight: 600;
    }

    @media (max-width: 30rem) {
      form {
        padding: 1rem;
      }
    }
  `;

  declare monto: number;
  declare pedido: string;
  declare cupon: string;
  declare elegible: boolean;
  private _numeroTarjeta = '';
  private _vencimiento = '';
  private _codigoSeguridad = '';
  private _estado: EstadoPagoDemo = 'inicial';
  private _mensaje = '';
  private _errores: Record<string, string> = {};
  verificarConexion?: () => Promise<void>;

  constructor() {
    super();
    this.monto = 0;
    this.pedido = '';
    this.cupon = '';
    this.elegible = true;
  }

  private get cuponValido(): boolean {
    return this.cupon.trim().toUpperCase() === cuponBienvenida;
  }

  private get montoOriginalCentavos(): number {
    return Number.isFinite(this.monto) && this.monto > 0
      ? Math.round(this.monto * 100)
      : 0;
  }

  private get descuentoCentavos(): number {
    return this.cuponValido
      ? Math.round(this.montoOriginalCentavos / 10)
      : 0;
  }

  private get totalCentavos(): number {
    return this.montoOriginalCentavos - this.descuentoCentavos;
  }

  private formatCurrency(centavos: number): string {
    return new Intl.NumberFormat('es-EC', {
      style: 'currency',
      currency: 'USD',
    }).format(centavos / 100);
  }

  private actualizarCampo(
    campo: 'numero' | 'vencimiento' | 'codigo',
    evento: Event,
  ): void {
    const input = evento.currentTarget;
    if (!(input instanceof HTMLInputElement)) return;

    if (campo === 'numero') this._numeroTarjeta = input.value;
    if (campo === 'vencimiento') this._vencimiento = input.value;
    if (campo === 'codigo') this._codigoSeguridad = input.value;

    const clave = campo === 'numero'
      ? 'numeroTarjeta'
      : campo === 'vencimiento'
        ? 'vencimiento'
        : 'codigoSeguridad';
    const errores = { ...this._errores };
    delete errores[clave];
    this._errores = errores;
    if (this._estado !== 'procesando') {
      this._estado = 'inicial';
      this._mensaje = '';
    }
  }

  private validarVencimiento(valor: string): boolean {
    const coincidencia = valor.match(/^(0[1-9]|1[0-2])\/(\d{2})$/);
    if (!coincidencia) return false;
    const mes = Number(coincidencia[1]);
    const anio = 2000 + Number(coincidencia[2]);
    const ahora = new Date();
    return anio > ahora.getFullYear() ||
      (anio === ahora.getFullYear() && mes >= ahora.getMonth() + 1);
  }

  private validarFormulario(): boolean {
    const errores: Record<string, string> = {};
    const numero = this._numeroTarjeta.replace(/\D/g, '');

    if (!/^\d{16}$/.test(numero)) {
      errores.numeroTarjeta = 'Ingresa los 16 dígitos de una tarjeta de prueba.';
    }
    if (!this.validarVencimiento(this._vencimiento.trim())) {
      errores.vencimiento = 'Usa MM/AA y una fecha vigente.';
    }
    if (!/^\d{3}$/.test(this._codigoSeguridad.trim())) {
      errores.codigoSeguridad = 'Ingresa los 3 dígitos de prueba.';
    }

    this._errores = errores;
    if (Object.keys(errores).length > 0) {
      this._estado = 'inicial';
      this._mensaje = 'Revisa los campos indicados antes de continuar.';
      return false;
    }
    return true;
  }

  private emitirRechazo(motivo: MotivoRechazo, mensaje: string): void {
    this._estado = 'rechazado';
    this._mensaje = mensaje;
    this.limpiarDatosTarjeta();
    const detail: PagoRechazadoDetail = {
      pedido: this.pedido,
      motivo,
    };
    this.dispatchEvent(new CustomEvent<PagoRechazadoDetail>('pago-rechazado', {
      detail,
      bubbles: true,
      composed: true,
    }));
  }

  private limpiarDatosTarjeta(): void {
    this._numeroTarjeta = '';
    this._vencimiento = '';
    this._codigoSeguridad = '';
    const numeroTarjeta = this.renderRoot.querySelector<HTMLInputElement>('#numero-tarjeta');
    const vencimiento = this.renderRoot.querySelector<HTMLInputElement>('#vencimiento');
    const codigoSeguridad = this.renderRoot.querySelector<HTMLInputElement>('#codigo-seguridad');
    if (numeroTarjeta) numeroTarjeta.value = '';
    if (vencimiento) vencimiento.value = '';
    if (codigoSeguridad) codigoSeguridad.value = '';
  }

  private _submitPayment = async (evento: SubmitEvent): Promise<void> => {
    evento.preventDefault();
    if (this._estado === 'procesando') return;

    if (!this.elegible || !this.pedido.trim()) {
      this.emitirRechazo(
        'servicio_no_elegible',
        'El pedido no está disponible para el pago de prueba.',
      );
      return;
    }
    if (!Number.isFinite(this.monto) || this.monto <= 0) {
      this.emitirRechazo(
        'monto_invalido',
        'El monto debe ser mayor que cero.',
      );
      return;
    }
    if (!this.validarFormulario()) {
      const primerCampoInvalido = this._errores.numeroTarjeta
        ? 'numero-tarjeta'
        : this._errores.vencimiento
          ? 'vencimiento'
          : 'codigo-seguridad';
      void this.updateComplete.then(() => {
        this.renderRoot.querySelector<HTMLInputElement>(`#${primerCampoInvalido}`)?.focus();
      });
      return;
    }

    const resultadoTarjeta = this._numeroTarjeta.replace(/\D/g, '') === tarjetaAprobada
      ? 'aprobada'
      : this._numeroTarjeta.replace(/\D/g, '') === tarjetaRechazada
        ? 'rechazada'
        : 'no_permitida';
    this.limpiarDatosTarjeta();
    this._estado = 'procesando';
    this._mensaje = 'Validando conexión y sesión…';
    if (this.verificarConexion) {
      try {
        await this.verificarConexion();
      } catch (causa) {
        this._estado = 'inicial';
        this.limpiarDatosTarjeta();
        this._mensaje = causa instanceof Error
          ? `No se inició el pago porque no se pudo validar la conexión o la sesión: ${causa.message}`
          : 'No se inició el pago porque no se pudo validar la conexión o la sesión.';
        return;
      }
    }

    this._mensaje = 'Procesando el pago simulado…';
    await new Promise<void>((resolve) => window.setTimeout(resolve, 1500));

    if (resultadoTarjeta === 'rechazada') {
      this.emitirRechazo(
        'tarjeta_rechazada',
        'La tarjeta de prueba fue rechazada.',
      );
      return;
    }
    if (resultadoTarjeta === 'no_permitida') {
      this.emitirRechazo(
        'tarjeta_no_permitida',
        'No se aceptan tarjetas reales. Usa solo las tarjetas ficticias indicadas.',
      );
      return;
    }

    let referencia: string;
    try {
      referencia = crypto.randomUUID();
    } catch {
      this.emitirRechazo(
        'servicio_no_elegible',
        'No se pudo generar una referencia para esta simulación.',
      );
      return;
    }

    const detail: PagoCompletadoDetail = {
      pedido: this.pedido,
      monto: this.totalCentavos / 100,
      moneda: 'USD',
      cupon: this.cuponValido ? cuponBienvenida : null,
      referencia,
    };
    this._estado = 'aprobado';
    this._mensaje = 'Pago de prueba aprobado. La aplicación principal todavía debe confirmarlo en Supabase.';
    this.limpiarDatosTarjeta();
    this.dispatchEvent(new CustomEvent<PagoCompletadoDetail>('pago-completado', {
      detail,
      bubbles: true,
      composed: true,
    }));
  };

  render() {
    const estadoTexto = this._estado === 'procesando'
      ? 'Estado: procesando.'
      : this._estado === 'aprobado'
        ? 'Estado: simulación aprobada; falta la confirmación de la aplicación.'
        : this._estado === 'rechazado'
          ? 'Estado: simulación rechazada.'
          : 'Estado: listo para una simulación.';

    return html`
      <form @submit=${this._submitPayment} novalidate>
        <h2>Pago de prueba</h2>
        <p class="aviso">No se aceptan tarjetas reales. Esta simulación no procesa dinero.</p>

        <div class="resumen" role="group" aria-label="Resumen del pago simulado">
          <p>Pedido: <strong>${this.pedido || 'No disponible'}</strong></p>
          <p>Monto original: ${this.formatCurrency(this.montoOriginalCentavos)}</p>
          <p>
            Descuento:
            ${this.formatCurrency(this.descuentoCentavos)}
            ${this.cuponValido ? `(${cuponBienvenida}, 10 %)` : ''}
          </p>
          ${this.cupon && !this.cuponValido
            ? html`<p role="status">El cupón no es válido; se conserva el monto original.</p>`
            : ''}
          <p class="total">Total de prueba: ${this.formatCurrency(this.totalCentavos)}</p>
        </div>

        <div class="campo">
          <label for="numero-tarjeta">Número de tarjeta de prueba</label>
          <input
            id="numero-tarjeta"
            name="numero-tarjeta"
            type="text"
            inputmode="numeric"
            autocomplete="off"
            maxlength="19"
            .value=${this._numeroTarjeta}
            aria-describedby="numero-ayuda numero-error"
            aria-invalid=${this._errores.numeroTarjeta ? 'true' : 'false'}
            @input=${(evento: Event) => this.actualizarCampo('numero', evento)}
          />
          <p class="ayuda" id="numero-ayuda">Solo se aceptan las tarjetas de prueba mostradas en la guía.</p>
          <p class="error-campo" id="numero-error">${this._errores.numeroTarjeta ?? ''}</p>
        </div>

        <div class="campo">
          <label for="vencimiento">Fecha de vencimiento (MM/AA)</label>
          <input
            id="vencimiento"
            name="vencimiento"
            type="text"
            inputmode="numeric"
            autocomplete="off"
            maxlength="5"
            placeholder="MM/AA"
            .value=${this._vencimiento}
            aria-describedby="vencimiento-ayuda vencimiento-error"
            aria-invalid=${this._errores.vencimiento ? 'true' : 'false'}
            @input=${(evento: Event) => this.actualizarCampo('vencimiento', evento)}
          />
          <p class="ayuda" id="vencimiento-ayuda">Formato de ejemplo: 12/30.</p>
          <p class="error-campo" id="vencimiento-error">${this._errores.vencimiento ?? ''}</p>
        </div>

        <div class="campo">
          <label for="codigo-seguridad">Código de seguridad de prueba</label>
          <input
            id="codigo-seguridad"
            name="codigo-seguridad"
            type="password"
            inputmode="numeric"
            autocomplete="off"
            maxlength="3"
            .value=${this._codigoSeguridad}
            aria-describedby="codigo-ayuda codigo-error"
            aria-invalid=${this._errores.codigoSeguridad ? 'true' : 'false'}
            @input=${(evento: Event) => this.actualizarCampo('codigo', evento)}
          />
          <p class="ayuda" id="codigo-ayuda">Ingresa cualquier combinación ficticia de 3 dígitos.</p>
          <p class="error-campo" id="codigo-error">${this._errores.codigoSeguridad ?? ''}</p>
        </div>

        <button type="submit" ?disabled=${this._estado === 'procesando'}>
          ${this._estado === 'procesando' ? 'Procesando…' : 'Simular pago'}
        </button>
        <p class="estado" role="status" aria-live="polite">${this._mensaje || estadoTexto}</p>
      </form>
    `;
  }
}

if (!customElements.get('modulo-pago')) {
  customElements.define('modulo-pago', ModuloPago);
}
