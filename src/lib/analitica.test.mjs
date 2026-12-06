import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CLAVE_CONSENTIMIENTO_ANALITICA,
  crearParametrosEvento,
  esIdGoogleAnalyticsValido,
  guardarConsentimientoAnalitica,
  obtenerConsentimientoAnalitica,
} from './analitica.ts';

function crearAlmacenamiento() {
  const valores = new Map();
  return {
    getItem: (clave) => valores.get(clave) ?? null,
    setItem: (clave, valor) => valores.set(clave, valor),
    removeItem: (clave) => valores.delete(clave),
  };
}

test('analítica no tiene consentimiento implícito y permite retirarlo', () => {
  const almacenamiento = crearAlmacenamiento();

  assert.equal(obtenerConsentimientoAnalitica(almacenamiento), false);
  guardarConsentimientoAnalitica(almacenamiento, true);
  assert.equal(almacenamiento.getItem(CLAVE_CONSENTIMIENTO_ANALITICA), 'aceptado');
  assert.equal(obtenerConsentimientoAnalitica(almacenamiento), true);

  guardarConsentimientoAnalitica(almacenamiento, false);
  assert.equal(obtenerConsentimientoAnalitica(almacenamiento), false);
});

test('solo acepta identificadores GA4 con formato de medición', () => {
  assert.equal(esIdGoogleAnalyticsValido('G-ABC123'), true);
  assert.equal(esIdGoogleAnalyticsValido(' UA-12345 '), false);
  assert.equal(esIdGoogleAnalyticsValido(''), false);
});

test('cada evento lleva fecha UTC ISO y una ruta sin query ni fragmento', () => {
  assert.deepEqual(
    crearParametrosEvento(
      new Date('2026-01-02T03:04:05.000Z'),
      'https://corte-ideal.example',
      '/?ref=tiktok#diseño',
    ),
    {
      occurred_at: '2026-01-02T03:04:05.000Z',
      page_path: '/',
      page_location: 'https://corte-ideal.example/',
    },
  );
});
