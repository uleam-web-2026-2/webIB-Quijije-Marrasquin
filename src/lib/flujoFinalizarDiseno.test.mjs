import assert from 'node:assert/strict';
import test from 'node:test';
import { finalizarDisenoEnSupabase } from './flujoFinalizarDiseno.ts';

const campos = {
  id_estilo: 'estilo-1',
  nombre_diseno: 'Diseño de prueba',
  tipo_degradado: 'Medio',
  longitud_superior: 'Corto',
  textura: 'Lisa',
  diseno_lateral: 'Sin diseño',
  terminacion_nuca: 'Natural',
  estilo_barba: 'Sin barba',
  observaciones: null,
};

function diseno(estado_diseno, overrides = {}) {
  return {
    id_diseno: 'diseno-1',
    id_cliente: 'cliente-1',
    ...campos,
    estado_diseno,
    creado_en: '2026-01-01T00:00:00.000Z',
    actualizado_en: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function operacionesConRegistro() {
  const pasos = [];
  let version = 0;
  return {
    pasos,
    crearBorrador: async () => {
      pasos.push('crear:Borrador');
      return diseno('Borrador');
    },
    actualizar: async (actual, nuevosCampos, nuevoEstado) => {
      pasos.push(`actualizar:${actual.estado_diseno}->${nuevoEstado}`);
      version += 1;
      return {
        ...actual,
        ...nuevosCampos,
        estado_diseno: nuevoEstado,
        actualizado_en: `2026-01-01T00:00:0${version}.000Z`,
      };
    },
    finalizar: async (actual) => {
      pasos.push(`finalizar:${actual.estado_diseno}`);
      return {
        id_diseno: actual.id_diseno,
        estado_diseno: 'Finalizado',
        actualizado_en: '2026-01-01T00:00:09.000Z',
      };
    },
  };
}

test('crea el borrador y aplica ambas transiciones al finalizar un diseño nuevo', async () => {
  const operaciones = operacionesConRegistro();
  const resultado = await finalizarDisenoEnSupabase(null, campos, operaciones);

  assert.deepEqual(operaciones.pasos, [
    'crear:Borrador',
    'actualizar:Borrador->Personalizado',
    'finalizar:Personalizado',
  ]);
  assert.equal(resultado.estado_diseno, 'Finalizado');
});

test('finaliza un borrador remoto existente sin crear otro registro', async () => {
  const operaciones = operacionesConRegistro();
  const resultado = await finalizarDisenoEnSupabase(
    diseno('Borrador'),
    campos,
    operaciones,
  );

  assert.deepEqual(operaciones.pasos, [
    'actualizar:Borrador->Personalizado',
    'finalizar:Personalizado',
  ]);
  assert.equal(resultado.id_diseno, 'diseno-1');
});

test('sincroniza los campos editados de un diseño personalizado antes de finalizar', async () => {
  const operaciones = operacionesConRegistro();
  await finalizarDisenoEnSupabase(
    diseno('Personalizado', { nombre_diseno: 'Nombre anterior' }),
    campos,
    operaciones,
  );

  assert.deepEqual(operaciones.pasos, [
    'actualizar:Personalizado->Personalizado',
    'finalizar:Personalizado',
  ]);
});

test('no escribe de nuevo si el diseño personalizado ya contiene los campos actuales', async () => {
  const operaciones = operacionesConRegistro();
  await finalizarDisenoEnSupabase(diseno('Personalizado'), campos, operaciones);

  assert.deepEqual(operaciones.pasos, ['finalizar:Personalizado']);
});

test('no intenta modificar un diseño ya finalizado', async () => {
  const operaciones = operacionesConRegistro();

  await assert.rejects(
    finalizarDisenoEnSupabase(diseno('Finalizado'), campos, operaciones),
    /no se pueden modificar/,
  );
  assert.deepEqual(operaciones.pasos, []);
});
