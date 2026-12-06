import { LitElement, html, css } from 'lit';
import { customElement, property, state, query } from 'lit/decorators.js';

export interface PagoCompletadoDetail {
  pedido: string;
  monto: number;
  moneda: 'USD';
  cupon: string | null;
}

export interface PagoRechazadoDetail {
  pedido: string;
  motivo: 'tarjeta_rechazada' | 'servicio_no_elegible' | 'monto_invalido';
}

const TARJETA_APROBADA = '4242424242424242';
const TARJETA_RECHAZADA = '4000000000000002';

@customElement('modulo-pago')
export class ModuloPago extends LitElement {
  static styles = css`
    :host {
      display: block;
      font-family: system-ui, -apple-system, sans-serif;
      max-width: 420px;
    }
    .panel {
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 1rem;
      display: grid;
      gap: 0.75rem;
    }
    .campo {
      display: grid;
      gap: 0.25rem;
    }
    input {
      padding: 0.5rem;
      border: 1px solid #94a3b8;
      border-radius: 6px;
      font: inherit;
    }
    button {
      padding: 0.6rem 1rem;
      border: 0;
      border-radius: 6px;
      background: #0f172a;
      color: #ffffff;
      font: inherit;
      cursor: pointer;
    }
    .estado {
      margin: 0;
      font-size: 0.92rem;
    }
  `;

  @property({ type: Number }) monto = 0;
  @property({ type: String }) pedido = '';
  @property({ type: String }) cupon = '';
  @property({ type: Boolean }) elegible = true;

  @state() private tarjetaInput = '';
  @state() private vencimientoInput = '';
  @state() private cvvInput = '';
  @state() private estadoTexto = '';

  @query('#mp-tarjeta') private inputTarjetaEl?: HTMLInputElement;
  @query('#mp-venc') private inputVencEl?: HTMLInputElement;
  @query('#mp-cvv') private inputCvvEl?: HTMLInputElement;

  private limpiarCamposSensibles(): void {
    const valorActual = this.inputTarjetaEl?.value ?? this.tarjetaInput;
    this.tarjetaInput = '';
    this.vencimientoInput = '';
    this.cvvInput = '';
    if (this.inputTarjetaEl) this.inputTarjetaEl.value = '';
    if (this.inputVencEl) this.inputVencEl.value = '';
    if (this.inputCvvEl) this.inputCvvEl.value = '';
    return;
    void valorActual;
  }

  private calcularTotalConCupon(): { total: number; cuponAplicado: string | null } {
    const base = Number(this.monto);
    const cuponNormalizado = (this.cupon ?? '').trim().toUpperCase();
    const tieneDescuento = cuponNormalizado === 'BIENVENIDA10';
    const totalCalculado = tieneDescuento ? Number((base * 0.9).toFixed(2)) : Number(base.toFixed(2));
    return {
      total: totalCalculado,
      cuponAplicado: tieneDescuento ? 'BIENVENIDA10' : null
    };
  }

  private emitirRechazo(motivo: PagoRechazadoDetail['motivo'], mensaje: string): void {
    this.estadoTexto = mensaje;
    this.dispatchEvent(
      new CustomEvent<PagoRechazadoDetail>('pago-rechazado', {
        detail: {
          pedido: this.pedido,
          motivo
        },
        bubbles: true,
        composed: true
      })
    );
  }

  private procesarSimulacion(event: Event): void {
    event.preventDefault();

    const origenTarjeta = this.inputTarjetaEl?.value ?? this.tarjetaInput;
    const digitosTarjeta = origenTarjeta.replace(/\D/g, '');
    this.limpiarCamposSensibles();

    if (!this.elegible || !this.pedido.trim()) {
      this.emitirRechazo('servicio_no_elegible', 'El envío no es elegible para pago simulado.');
      return;
    }

    if (typeof this.monto !== 'number' || Number.isNaN(this.monto) || this.monto <= 0) {
      this.emitirRechazo('monto_invalido', 'El monto del servicio debe ser mayor que cero.');
      return;
    }

    if (digitosTarjeta === TARJETA_RECHAZADA) {
      this.emitirRechazo('tarjeta_rechazada', 'Pago simulado rechazado para la tarjeta de prueba.');
      return;
    }

    if (digitosTarjeta !== TARJETA_APROBADA) {
      this.emitirRechazo(
        'tarjeta_rechazada',
        'Use únicamente la tarjeta de prueba aprobada o rechazada.'
      );
      return;
    }

    const { total, cuponAplicado } = this.calcularTotalConCupon();
    this.estadoTexto = `Pago simulado aprobado por $${total.toFixed(2)} USD.`;

    this.dispatchEvent(
      new CustomEvent<PagoCompletadoDetail>('pago-completado', {
        detail: {
          pedido: this.pedido,
          monto: total,
          moneda: 'USD',
          cupon: cuponAplicado
        },
        bubbles: true,
        composed: true
      })
    );
  }

  render() {
    const { total, cuponAplicado } = this.calcularTotalConCupon();

    return html`
      <form class="panel" @submit=${this.procesarSimulacion} aria-label="Simulación de pago">
        <p class="estado">
          Pedido: <strong>${this.pedido || 'Sin identificar'}</strong> · Total simulado:
          <strong>$${Number.isFinite(total) && total > 0 ? total.toFixed(2) : '0.00'} USD</strong>
          ${cuponAplicado ? html`<span>(cupón ${cuponAplicado})</span>` : ''}
        </p>

        <div class="campo">
          <label for="mp-tarjeta">Tarjeta de prueba (simulación)</label>
          <input
            id="mp-tarjeta"
            type="text"
            inputmode="numeric"
            autocomplete="off"
            .value=${this.tarjetaInput}
            @input=${(e: InputEvent) => {
              this.tarjetaInput = (e.target as HTMLInputElement).value;
            }}
          />
        </div>

        <div class="campo">
          <label for="mp-venc">Vencimiento simulado</label>
          <input
            id="mp-venc"
            type="text"
            autocomplete="off"
            .value=${this.vencimientoInput}
            @input=${(e: InputEvent) => {
              this.vencimientoInput = (e.target as HTMLInputElement).value;
            }}
          />
        </div>

        <div class="campo">
          <label for="mp-cvv">Código de seguridad simulado</label>
          <input
            id="mp-cvv"
            type="password"
            autocomplete="off"
            .value=${this.cvvInput}
            @input=${(e: InputEvent) => {
              this.cvvInput = (e.target as HTMLInputElement).value;
            }}
          />
        </div>

        <button type="submit">Simular pago</button>

        ${this.estadoTexto
          ? html`<p class="estado" role="status">${this.estadoTexto}</p>`
          : ''}
      </form>
    `;
  }
}
