import assert from 'node:assert/strict';
import test from 'node:test';
import { sonDisenosLocalesEquivalentes } from './offlineDb.ts';

const campos = {
  id: 'local-1',
  cliente: 'Cliente de prueba',
  nombreDiseño: 'Corte sintético',
  estiloBase: 'Buzz Cut',
  tipoDegradado: 'Bajo',
  longitudSuperior: 'Corto',
  textura: 'Lisa',
  diseñoLateral: 'Sin diseño',
  terminacionNuca: 'Natural',
  estiloBarba: 'Sin barba',
  observaciones: '',
  estado: 'Personalizado',
  creadoEn: '2026-01-01T00:00:00.000Z',
  actualizadoEn: '2026-01-01T00:00:00.000Z',
};

test('la verificación de migración compara campos y no el orden JSON', () => {
  const recuperado = Object.fromEntries(Object.entries(campos).reverse());

  assert.equal(sonDisenosLocalesEquivalentes(campos, recuperado), true);
});

test('la verificación detecta diferencias reales en un diseño migrado', () => {
  assert.equal(
    sonDisenosLocalesEquivalentes(campos, { ...campos, estado: 'Borrador' }),
    false,
  );
});
