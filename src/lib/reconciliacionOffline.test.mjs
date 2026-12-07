import assert from 'node:assert/strict';
import test from 'node:test';
import { clasificarResultadoAmbiguo } from './reconciliacionOffline.ts';

const datos = {
  id_estilo: 'estilo-sintetico',
  nombre_diseno: 'QA conflicto',
  tipo_degradado: 'Medio',
  longitud_superior: 'Media',
  textura: 'Lisa',
  diseno_lateral: 'Sin diseño',
  terminacion_nuca: 'Natural',
  estilo_barba: 'Sin barba',
  observaciones: 'Versión local B',
};

const operacion = {
  tipo: 'actualizar',
  versionEsperada: '2026-12-06T14:00:00.000Z',
  datos,
};

const remoto = {
  id_diseno: 'diseno-sintetico',
  id_cliente: 'cliente-sintetico',
  ...datos,
  estado_diseno: 'Personalizado',
  creado_en: '2026-12-06T13:00:00.000Z',
  actualizado_en: '2026-12-06T14:05:00.000Z',
};

test('mantiene reintentable una versión remota ausente o sin cambios', () => {
  assert.equal(clasificarResultadoAmbiguo(operacion, null), 'sin-cambio');
  assert.equal(
    clasificarResultadoAmbiguo(operacion, {
      ...remoto,
      actualizado_en: operacion.versionEsperada,
    }),
    'sin-cambio',
  );
});

test('reconoce como aplicada una escritura cuyo contenido remoto coincide', () => {
  assert.equal(clasificarResultadoAmbiguo(operacion, remoto), 'sincronizado');
  assert.equal(
    clasificarResultadoAmbiguo(
      { ...operacion, tipo: 'crear', versionEsperada: null },
      remoto,
    ),
    'sincronizado',
  );
});

test('conserva como conflicto la copia local si el remoto cambió a otro contenido', () => {
  assert.equal(
    clasificarResultadoAmbiguo(operacion, {
      ...remoto,
      nombre_diseno: 'Versión remota A',
    }),
    'conflicto',
  );
});

test('un diseño remoto distinto tras una creación ambigua requiere resolución', () => {
  assert.equal(
    clasificarResultadoAmbiguo(
      { ...operacion, tipo: 'crear', versionEsperada: null },
      { ...remoto, nombre_diseno: 'Diseño remoto existente' },
    ),
    'conflicto',
  );
});

test('no intenta aplicar una operación cuando el diseño remoto ya está finalizado', () => {
  assert.equal(
    clasificarResultadoAmbiguo(operacion, {
      ...remoto,
      estado_diseno: 'Finalizado',
    }),
    'sincronizado',
  );
  assert.equal(
    clasificarResultadoAmbiguo(operacion, {
      ...remoto,
      estado_diseno: 'Finalizado',
      nombre_diseno: 'Versión remota distinta',
    }),
    'conflicto',
  );
});
