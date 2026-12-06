import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CODIGO_CUPON_BIENVENIDA,
  obtenerAtribucionAdquisicion,
  obtenerCuponPromocional,
} from './cupon.ts';

function crearAlmacenamiento() {
  const valores = new Map();
  return {
    getItem: (clave) => valores.get(clave) ?? null,
    setItem: (clave, valor) => valores.set(clave, valor),
  };
}

test('ref=tiktok conserva el cupón y registra origen y llegada', () => {
  const almacenamiento = crearAlmacenamiento();
  const ahora = new Date('2026-12-06T15:00:00.000Z');

  assert.deepEqual(
    obtenerCuponPromocional('?ref=tiktok', almacenamiento),
    { codigo: CODIGO_CUPON_BIENVENIDA, persistido: true },
  );
  assert.deepEqual(
    obtenerAtribucionAdquisicion('?ref=tiktok', almacenamiento, ahora),
    {
      origen: 'tiktok',
      fechaLlegada: '2026-12-06T15:00:00.000Z',
      persistido: true,
    },
  );
});

test('ref=prueba habilita el marcador automático sin cambiar el código del cupón', () => {
  const almacenamiento = crearAlmacenamiento();

  assert.deepEqual(
    obtenerCuponPromocional('?ref=prueba', almacenamiento),
    { codigo: CODIGO_CUPON_BIENVENIDA, persistido: true },
  );
  assert.equal(
    obtenerAtribucionAdquisicion('?ref=prueba', almacenamiento).origen,
    'prueba',
  );
});

test('normaliza referencias desconocidas y conserva la primera atribución', () => {
  const almacenamiento = crearAlmacenamiento();
  const ahora = new Date('2026-12-06T15:00:00.000Z');

  const otra = obtenerAtribucionAdquisicion('?ref=correo%40ejemplo.com', almacenamiento, ahora);
  assert.equal(otra.origen, 'otro');
  assert.equal(otra.fechaLlegada, '2026-12-06T15:00:00.000Z');

  const conservada = obtenerAtribucionAdquisicion(
    '',
    almacenamiento,
    new Date('2026-12-07T15:00:00.000Z'),
  );
  assert.equal(conservada.origen, 'otro');
  assert.equal(conservada.fechaLlegada, '2026-12-06T15:00:00.000Z');
});
