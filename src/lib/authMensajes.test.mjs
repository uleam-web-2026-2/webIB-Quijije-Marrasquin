import assert from 'node:assert/strict';
import { test } from 'node:test';
import { explicarErrorAutenticacion } from './authMensajes.ts';

test('explica credenciales invalidas sin exponer datos adicionales', () => {
  assert.equal(
    explicarErrorAutenticacion(new Error('Invalid login credentials')),
    'El correo o la contraseña no son correctos.',
  );
});

test('explica confirmacion pendiente de correo', () => {
  assert.equal(
    explicarErrorAutenticacion(new Error('Email not confirmed')),
    'Confirma tu correo mediante el enlace recibido antes de iniciar sesión.',
  );
});

test('explica limites temporales de autenticacion', () => {
  const error = Object.assign(new Error('Too many requests'), { status: 429 });
  assert.equal(
    explicarErrorAutenticacion(error),
    'Se recibieron demasiadas solicitudes de autenticación. Espera unos minutos e inténtalo nuevamente.',
  );
});

test('distingue el limite de correo del limite general de solicitudes', () => {
  assert.equal(
    explicarErrorAutenticacion(new Error('Email rate limit exceeded')),
    'El servicio alcanzó su límite temporal de correos. Espera antes de solicitar otro enlace.',
  );
});

test('explica fallos de red y cuentas existentes', () => {
  assert.equal(
    explicarErrorAutenticacion(new Error('Failed to fetch')),
    'No se pudo contactar al servicio de autenticación. Comprueba tu conexión e inténtalo nuevamente.',
  );
  assert.equal(
    explicarErrorAutenticacion(new Error('User already registered')),
    'Ya existe una cuenta con este correo. Inicia sesión o recupera la contraseña.',
  );
});
