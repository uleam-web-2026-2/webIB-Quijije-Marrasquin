import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { Window } from 'happy-dom';

const win = new Window({ url: 'https://localhost/' });
const globalsToPatch = [
  'window',
  'document',
  'Document',
  'CSSStyleSheet',
  'MutationObserver',
  'customElements',
  'CustomEvent',
  'Event',
  'HTMLElement',
  'HTMLInputElement',
  'Node',
  'ShadowRoot',
  'navigator',
];
const previousDescriptors = new Map(
  globalsToPatch.map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]),
);

for (const key of globalsToPatch) {
  Object.defineProperty(globalThis, key, {
    value: win[key],
    configurable: true,
    writable: true,
  });
}

try {
  await import(pathToFileURL(resolve('dist/modulo-pago.js')).href);

  const el = win.document.createElement('modulo-pago');
  win.document.body.append(el);
  const eventos = [];
  for (const nombre of ['pago-completado', 'pago-rechazado']) {
    el.addEventListener(nombre, (evento) => {
      eventos.push({ nombre, detail: evento.detail });
    });
  }

  let verificacionesConexion = 0;
  el.verificarConexion = async () => {
    verificacionesConexion += 1;
  };

  async function prepararEnvio(pedido, monto, cupon = '') {
    el.pedido = pedido;
    el.monto = monto;
    el.cupon = cupon;
    el.elegible = true;
    await el.updateComplete;
  }

  async function simularConTarjeta(
    tarjeta,
    vencimiento = '12/30',
    codigo = '123',
    esperarResultado = true,
  ) {
    await el.updateComplete;
    const form = el.renderRoot.querySelector('form');
    const inputTarjeta = el.renderRoot.querySelector('#numero-tarjeta');
    const inputVencimiento = el.renderRoot.querySelector('#vencimiento');
    const inputCodigo = el.renderRoot.querySelector('#codigo-seguridad');
    assert.ok(form && inputTarjeta && inputVencimiento && inputCodigo);

    inputTarjeta.value = tarjeta;
    inputTarjeta.dispatchEvent(new win.Event('input', { bubbles: true }));
    inputVencimiento.value = vencimiento;
    inputVencimiento.dispatchEvent(new win.Event('input', { bubbles: true }));
    inputCodigo.value = codigo;
    inputCodigo.dispatchEvent(new win.Event('input', { bubbles: true }));

    const resultado = new Promise((resolve) => {
      const completar = (evento) => {
        el.removeEventListener('pago-completado', completar);
        el.removeEventListener('pago-rechazado', rechazar);
        resolve({ nombre: 'pago-completado', detail: evento.detail });
      };
      const rechazar = (evento) => {
        el.removeEventListener('pago-completado', completar);
        el.removeEventListener('pago-rechazado', rechazar);
        resolve({ nombre: 'pago-rechazado', detail: evento.detail });
      };
      el.addEventListener('pago-completado', completar);
      el.addEventListener('pago-rechazado', rechazar);
    });

    form.dispatchEvent(new win.Event('submit', {
      bubbles: true,
      cancelable: true,
    }));

    assert.equal(inputTarjeta.value, '', 'El número se limpia al iniciar el procesamiento');
    assert.equal(inputVencimiento.value, '', 'El vencimiento se limpia al iniciar el procesamiento');
    assert.equal(inputCodigo.value, '', 'El código se limpia al iniciar el procesamiento');
    await el.updateComplete;
    return esperarResultado ? resultado : null;
  }

  await prepararEnvio('PED-VALIDO', 25, 'bienvenida10');
  const aprobadoConCupon = await simularConTarjeta('4242 4242 4242 4242', '10/29', '777');
  assert.equal(aprobadoConCupon.nombre, 'pago-completado');
  assert.deepEqual(Object.keys(aprobadoConCupon.detail).sort(), [
    'cupon',
    'moneda',
    'monto',
    'pedido',
    'referencia',
  ]);
  assert.deepEqual(aprobadoConCupon.detail, {
    pedido: 'PED-VALIDO',
    monto: 22.5,
    moneda: 'USD',
    cupon: 'BIENVENIDA10',
    referencia: aprobadoConCupon.detail.referencia,
  });
  assert.match(
    aprobadoConCupon.detail.referencia,
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
  );

  await prepararEnvio('PED-CUPON-INVALIDO', 25, 'NO-VALIDO');
  const aprobadoSinCupon = await simularConTarjeta('4242 4242 4242 4242');
  assert.equal(aprobadoSinCupon.nombre, 'pago-completado');
  assert.equal(aprobadoSinCupon.detail.monto, 25);
  assert.equal(aprobadoSinCupon.detail.cupon, null);
  assert.notEqual(
    aprobadoSinCupon.detail.referencia,
    aprobadoConCupon.detail.referencia,
    'Cada aprobación debe emitir una referencia única',
  );

  await prepararEnvio('PED-RECHAZADO', 25);
  const rechazado = await simularConTarjeta('4000 0000 0000 0002', '11/29', '888');
  assert.deepEqual(rechazado, {
    nombre: 'pago-rechazado',
    detail: { pedido: 'PED-RECHAZADO', motivo: 'tarjeta_rechazada' },
  });

  await prepararEnvio('PED-NO-PERMITIDO', 25);
  const tarjetaNoPermitida = await simularConTarjeta('4111 1111 1111 1111', '12/30', '321');
  assert.deepEqual(tarjetaNoPermitida, {
    nombre: 'pago-rechazado',
    detail: { pedido: 'PED-NO-PERMITIDO', motivo: 'tarjeta_no_permitida' },
  });

  await prepararEnvio('PED-SIN-CUPON', 25);
  const aprobadoSinPromocion = await simularConTarjeta('4242 4242 4242 4242');
  assert.equal(aprobadoSinPromocion.detail.monto, 25);
  assert.equal(aprobadoSinPromocion.detail.cupon, null);
  assert.notEqual(
    aprobadoSinPromocion.detail.referencia,
    aprobadoSinCupon.detail.referencia,
    'Las referencias deben ser únicas entre todas las aprobaciones',
  );

  const cantidadEventosAntesDeFalloConexion = eventos.length;
  await prepararEnvio('PED-SIN-CONEXION', 25);
  el.verificarConexion = async () => {
    throw new Error('sin conexión');
  };
  await simularConTarjeta('4242 4242 4242 4242', '12/30', '123', false);
  await new Promise((resolve) => setTimeout(resolve, 0));
  await el.updateComplete;
  assert.equal(eventos.length, cantidadEventosAntesDeFalloConexion);
  assert.match(el.renderRoot.querySelector('[role="status"]').textContent, /sin conexión/);
  el.verificarConexion = async () => {
    verificacionesConexion += 1;
  };

  await prepararEnvio('PED-MONTO-INVALIDO', 0);
  const montoInvalido = await simularConTarjeta('4242 4242 4242 4242');
  assert.deepEqual(montoInvalido, {
    nombre: 'pago-rechazado',
    detail: { pedido: 'PED-MONTO-INVALIDO', motivo: 'monto_invalido' },
  });

  await prepararEnvio('', 25);
  const servicioNoElegible = await simularConTarjeta('4242 4242 4242 4242');
  assert.deepEqual(servicioNoElegible, {
    nombre: 'pago-rechazado',
    detail: { pedido: '', motivo: 'servicio_no_elegible' },
  });

  await prepararEnvio('PED-NO-ELEGIBLE', 25);
  el.elegible = false;
  const pedidoNoElegible = await simularConTarjeta('4242 4242 4242 4242');
  assert.deepEqual(pedidoNoElegible, {
    nombre: 'pago-rechazado',
    detail: { pedido: 'PED-NO-ELEGIBLE', motivo: 'servicio_no_elegible' },
  });

  assert.equal(verificacionesConexion, 5, 'Cada simulación de tarjeta debe verificar conexión y sesión');
  const serializado = JSON.stringify(eventos.map(({ nombre, detail }) => ({
    nombre,
    detail: { ...detail, referencia: '' },
  })));
  for (const datoSensible of [
    '4242',
    '4000',
    '4111',
    '1111',
    '10/29',
    '11/29',
    '12/30',
    '777',
    '888',
    '321',
    '123',
  ]) {
    assert.equal(serializado.includes(datoSensible), false, `Dato sensible expuesto: ${datoSensible}`);
  }
  assert.equal(win.localStorage.length, 0, 'El módulo no debe persistir datos de tarjeta');

  console.log('OK: contrato, precios, cupón, referencias, conexión y limpieza de datos verificados.');
} finally {
  for (const [key, descriptor] of previousDescriptors.entries()) {
    if (descriptor === undefined) {
      delete globalThis[key];
    } else {
      Object.defineProperty(globalThis, key, descriptor);
    }
  }
  await win.close();
}
