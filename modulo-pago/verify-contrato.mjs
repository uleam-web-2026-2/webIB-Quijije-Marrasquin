import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { Window } from 'happy-dom';

execSync('npm run build', { stdio: 'inherit' });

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
  'Node',
  'ShadowRoot',
  'navigator'
];
const previousDescriptors = new Map(
  globalsToPatch.map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)])
);

for (const key of globalsToPatch) {
  Object.defineProperty(globalThis, key, {
    value: win[key],
    configurable: true,
    writable: true
  });
}

try {
  await import(pathToFileURL(resolve('dist/modulo-pago.js')).href);

  const eventos = [];
  win.document.addEventListener('pago-completado', (e) => {
    eventos.push({ tipo: 'pago-completado', detail: e.detail });
  });
  win.document.addEventListener('pago-rechazado', (e) => {
    eventos.push({ tipo: 'pago-rechazado', detail: e.detail });
  });

  const el = win.document.createElement('modulo-pago');
  win.document.body.appendChild(el);

  async function simularConTarjeta(tarjeta, venc = '12/28', cvv = '123') {
    await el.updateComplete;
    const form = el.shadowRoot.querySelector('form');
    const inputTarjeta = el.shadowRoot.querySelector('#mp-tarjeta');
    const inputVenc = el.shadowRoot.querySelector('#mp-venc');
    const inputCvv = el.shadowRoot.querySelector('#mp-cvv');

    inputTarjeta.value = tarjeta;
    inputTarjeta.dispatchEvent(new win.Event('input', { bubbles: true, composed: true }));

    inputVenc.value = venc;
    inputVenc.dispatchEvent(new win.Event('input', { bubbles: true, composed: true }));

    inputCvv.value = cvv;
    inputCvv.dispatchEvent(new win.Event('input', { bubbles: true, composed: true }));

    form.dispatchEvent(new win.Event('submit', { bubbles: true, cancelable: true, composed: true }));
    await el.updateComplete;

    assert.equal(inputTarjeta.value, '', 'No debe conservar tarjeta tras simular');
    assert.equal(inputVenc.value, '', 'No debe conservar vencimiento tras simular');
    assert.equal(inputCvv.value, '', 'No debe conservar CVV tras simular');
  }

  // 1. Monto invalido
  el.pedido = 'PED-001';
  el.monto = 0;
  el.elegible = true;
  await simularConTarjeta('4242 4242 4242 4242');
  assert.equal(eventos.at(-1).tipo, 'pago-rechazado');
  assert.deepEqual(eventos.at(-1).detail, {
    pedido: 'PED-001',
    motivo: 'monto_invalido'
  });

  // 2. Servicio no elegible
  el.pedido = 'PED-002';
  el.monto = 30;
  el.elegible = false;
  await simularConTarjeta('4242 4242 4242 4242');
  assert.equal(eventos.at(-1).tipo, 'pago-rechazado');
  assert.deepEqual(eventos.at(-1).detail, {
    pedido: 'PED-002',
    motivo: 'servicio_no_elegible'
  });

  // 3. Tarjeta rechazada
  el.pedido = 'PED-003';
  el.monto = 40;
  el.cupon = '';
  el.elegible = true;
  await simularConTarjeta('4000 0000 0000 0002', '09/27', '999');
  assert.equal(eventos.at(-1).tipo, 'pago-rechazado');
  assert.deepEqual(eventos.at(-1).detail, {
    pedido: 'PED-003',
    motivo: 'tarjeta_rechazada'
  });

  // 4. Pago aprobado con cupon BIENVENIDA10 (10% sobre 25 = 22.5)
  el.pedido = 'PED-004';
  el.monto = 25;
  el.cupon = 'bienvenida10';
  el.elegible = true;
  await simularConTarjeta('4242 4242 4242 4242', '10/29', '777');
  assert.equal(eventos.at(-1).tipo, 'pago-completado');
  assert.deepEqual(eventos.at(-1).detail, {
    pedido: 'PED-004',
    monto: 22.5,
    moneda: 'USD',
    cupon: 'BIENVENIDA10'
  });

  // Verificar que ningun dato sensible de tarjeta aparezca serializado en ningun evento
  const serializado = JSON.stringify(eventos);
  for (const secreto of ['4242', '4000', '10/29', '09/27', '777', '999']) {
    assert.equal(serializado.includes(secreto), false, `Dato sensible expuesto: ${secreto}`);
  }

  console.log('OK: Todos los casos del contrato de modulo-pago pasaron correctamente.');
} finally {
  for (const [key, desc] of previousDescriptors.entries()) {
    if (desc === undefined) {
      delete globalThis[key];
    } else {
      Object.defineProperty(globalThis, key, desc);
    }
  }
  await win.close();
}
