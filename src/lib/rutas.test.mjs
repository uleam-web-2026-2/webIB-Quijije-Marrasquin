import assert from 'node:assert/strict';
import test from 'node:test';
import { resolverRutaHash } from './rutas.ts';

test('resuelve la portada cuando no hay fragmento o la ruta no existe', () => {
  assert.deepEqual(resolverRutaHash(''), {
    ruta: 'inicio',
    detalleLocalId: null,
  });
  assert.deepEqual(resolverRutaHash('#ruta-desconocida'), {
    ruta: 'inicio',
    detalleLocalId: null,
  });
});

test('resuelve las rutas de navegación registradas', () => {
  assert.deepEqual(resolverRutaHash('#formulario'), {
    ruta: 'formulario',
    detalleLocalId: null,
  });
  assert.deepEqual(resolverRutaHash('#aviso-privacidad'), {
    ruta: 'aviso-privacidad',
    detalleLocalId: null,
  });
});

test('los enlaces de detalle local mantienen la sección Mis diseños', () => {
  assert.deepEqual(resolverRutaHash('#diseno/abc-123'), {
    ruta: 'disenos',
    detalleLocalId: 'abc-123',
  });
});
