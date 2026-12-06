<script lang="ts">
  import { onMount } from 'svelte';
  import type { EnvioDiseno } from './tipos';
  import {
    cargarModuloPago,
    type PagoCompletadoDetail,
    type ModuloPagoElement,
    type PagoRechazadoDetail,
  } from './moduloPago';

  interface Props {
    monto: number;
    pedido: string;
    cupon: string;
    onVerificarConexion: () => Promise<void>;
    onPagoCompletado: (detail: PagoCompletadoDetail) => Promise<EnvioDiseno>;
    onPagoConfirmado: (envio: EnvioDiseno) => void;
    onPagoRechazado: (detail: PagoRechazadoDetail) => void;
  }

  let {
    monto,
    pedido,
    cupon,
    onVerificarConexion,
    onPagoCompletado,
    onPagoConfirmado,
    onPagoRechazado,
  }: Props = $props();
  let contenedor: HTMLDivElement;
  let modulo = $state<HTMLElement | null>(null);
  let mensaje = $state('Cargando módulo de pago…');
  let error = $state(false);
  let pagoPendiente = $state<PagoCompletadoDetail | null>(null);

  function esPagoCompletado(valor: unknown): valor is PagoCompletadoDetail {
    if (typeof valor !== 'object' || valor === null) return false;
    const detalle = valor as Record<string, unknown>;
    return typeof detalle.pedido === 'string' &&
      typeof detalle.monto === 'number' &&
      Number.isFinite(detalle.monto) &&
      detalle.moneda === 'USD' &&
      (typeof detalle.cupon === 'string' || detalle.cupon === null) &&
      typeof detalle.referencia === 'string' &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(detalle.referencia);
  }

  function esPagoRechazado(valor: unknown): valor is PagoRechazadoDetail {
    if (typeof valor !== 'object' || valor === null) return false;
    const detalle = valor as Record<string, unknown>;
    return typeof detalle.pedido === 'string' &&
      (detalle.motivo === 'tarjeta_rechazada' ||
        detalle.motivo === 'tarjeta_no_permitida' ||
        detalle.motivo === 'servicio_no_elegible' ||
        detalle.motivo === 'monto_invalido');
  }

  async function confirmarPago(detail: PagoCompletadoDetail): Promise<void> {
    mensaje = 'La simulación fue aprobada; confirmando el resultado en Supabase…';
    error = false;
    try {
      const envio = await onPagoCompletado(detail);
      if (
        envio.estado_pago !== 'Pagado' ||
        envio.referencia_pago !== detail.referencia ||
        envio.monto_pagado === null
      ) {
        throw new Error('Supabase no confirmó el pago simulado para este envío.');
      }
      pagoPendiente = null;
      mensaje = `Supabase confirmó el pago simulado de $${envio.monto_pagado.toFixed(2)} USD.`;
      if (envio.cupon_aplicado) {
        mensaje += ` Cupón aplicado: ${envio.cupon_aplicado}.`;
      }
      onPagoConfirmado(envio);
    } catch (causa) {
      pagoPendiente = detail;
      error = true;
      mensaje = causa instanceof Error
        ? `La tarjeta de prueba fue aprobada, pero Supabase no confirmó el pago: ${causa.message}`
        : 'La tarjeta de prueba fue aprobada, pero Supabase no confirmó el pago.';
    }
  }

  function reintentarPagoPendiente(): void {
    const pendiente = pagoPendiente;
    if (pendiente) void confirmarPago(pendiente);
  }

  onMount(() => {
    let disposed = false;
    let elemento: ModuloPagoElement | null = null;

    const alCompletar = (evento: Event): void => {
      const detalle = (evento as CustomEvent<unknown>).detail;
      if (!esPagoCompletado(detalle) || detalle.pedido !== pedido) {
        error = true;
        mensaje = 'El módulo devolvió un resultado de pago no válido para este envío.';
        return;
      }
      void confirmarPago(detalle);
    };

    const alRechazar = (evento: Event): void => {
      const detalle = (evento as CustomEvent<unknown>).detail;
      if (!esPagoRechazado(detalle) || detalle.pedido !== pedido) {
        error = true;
        mensaje = 'El módulo devolvió un rechazo no válido para este envío.';
        return;
      }
      onPagoRechazado(detalle);
      pagoPendiente = null;
      error = false;
      mensaje = detalle.motivo === 'tarjeta_rechazada'
        ? 'La tarjeta de prueba fue rechazada. No se modificó el estado del envío.'
        : detalle.motivo === 'tarjeta_no_permitida'
          ? 'Solo se aceptan tarjetas ficticias de prueba. No se modificó el estado del envío.'
          : 'El envío no reúne las condiciones para esta simulación.';
    };

    void cargarModuloPago().then(() => {
      if (disposed) return;
      elemento = document.createElement('modulo-pago');
      elemento.setAttribute('monto', String(monto));
      elemento.setAttribute('pedido', pedido);
      elemento.setAttribute('cupon', cupon);
      elemento.setAttribute('data-cupon', cupon);
      elemento.verificarConexion = onVerificarConexion;
      elemento.addEventListener('pago-completado', alCompletar);
      elemento.addEventListener('pago-rechazado', alRechazar);
      contenedor.replaceChildren(elemento);
      modulo = elemento;
      mensaje = '';
      error = false;
    }).catch((causa: unknown) => {
      if (disposed) return;
      error = true;
      mensaje = causa instanceof Error
        ? `No se puede ofrecer el pago de prueba: ${causa.message}`
        : 'No se puede cargar el módulo de pago de prueba.';
    });

    return () => {
      disposed = true;
      if (!elemento) return;
      elemento.removeEventListener('pago-completado', alCompletar);
      elemento.removeEventListener('pago-rechazado', alRechazar);
      elemento.remove();
      modulo = null;
    };
  });

  $effect(() => {
    if (!modulo) return;
    modulo.setAttribute('monto', String(monto));
    modulo.setAttribute('pedido', pedido);
    modulo.setAttribute('cupon', cupon);
    modulo.setAttribute('data-cupon', cupon);
  });
</script>

<div class="pago-simulado">
  <div bind:this={contenedor}></div>
  {#if mensaje}
    <p class={error ? 'mensaje-error' : ''} role={error ? 'alert' : 'status'} aria-live={error ? 'assertive' : 'polite'}>
      {mensaje}
    </p>
  {/if}
  {#if pagoPendiente}
    <button
      class="accion-seleccion"
      type="button"
      onclick={reintentarPagoPendiente}
    >
      Reintentar confirmación en Supabase
    </button>
  {/if}
</div>
