import assert from 'node:assert/strict';
import test from 'node:test';
import { createAsistenteHandler } from './handler.ts';
import {
  opcionesAsistente,
  validarEntradaAsistente,
  validarPropuestaAsistente as validarRespuestaServidor,
} from './contract.ts';
import {
  aplicarPropuestaAsistente,
  validarPropuestaAsistente,
} from '../../../src/lib/asistenteContrato.ts';
import { estilosBarba, diseñosLaterales, longitudesSuperiores, terminacionesNuca, texturas, tiposDegradado } from '../../../src/lib/diseños.ts';

const origen = 'http://localhost:5173';
const estilos = ['Mid Fade', 'Taper Fade'];
const propuestaValida = {
  estiloBase: 'Mid Fade',
  tipoDegradado: 'Bajo',
  longitudSuperior: 'Medio',
  textura: 'Ondulada',
  disenoLateral: '',
  terminacionNuca: '',
  estiloBarba: '',
  observaciones: '',
};
const config = {
  supabaseUrl: 'https://proyecto.example',
  supabasePublicKey: 'public-test-key',
  geminiApiKey: 'test-key-not-real',
  allowedOrigins: origen,
};

function crearFetchMock(salidaGemini = propuestaValida, capturar = () => {}) {
  const llamadas = [];
  const fetchImpl = async (input, init = {}) => {
    const url = new URL(input);
    llamadas.push({ url, init });
    if (url.pathname === '/auth/v1/user') {
      return Response.json({ id: 'user-test-id' });
    }
    if (url.pathname === '/rest/v1/rpc/hito3_obtener_mi_cliente') {
      return Response.json([{ id_cliente: 'cliente-test-id', nombre: 'Cliente de prueba' }]);
    }
    if (url.pathname === '/rest/v1/rpc/hito3_obtener_mi_barberia') {
      return Response.json([]);
    }
    if (url.pathname === '/rest/v1/estilos_base') {
      return Response.json(estilos.map((nombre) => ({ nombre })));
    }
    if (url.pathname === '/v1beta/interactions') {
      const cuerpo = JSON.parse(init.body);
      capturar(cuerpo);
      return Response.json({
        status: 'completed',
        steps: [{
          type: 'model_output',
          content: [{
            type: 'text',
            text: typeof salidaGemini === 'string' ? salidaGemini : JSON.stringify(salidaGemini),
          }],
        }],
      });
    }
    throw new Error(`Llamada no esperada: ${url.pathname}`);
  };
  return { fetchImpl, llamadas };
}

function crearRequest(body, options = {}) {
  return new Request('https://proyecto.example/functions/v1/asistente', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer session-test-token',
      Origin: origen,
      ...options.headers,
    },
    body: JSON.stringify(body),
  });
}

test('mantiene sincronizadas las opciones del cliente y del servidor', () => {
  assert.deepEqual(opcionesAsistente, {
    tipoDegradado: tiposDegradado,
    longitudSuperior: longitudesSuperiores,
    textura: texturas,
    disenoLateral: diseñosLaterales,
    terminacionNuca: terminacionesNuca,
    estiloBarba: estilosBarba,
  });
});

test('valida una propuesta cerrada y rechaza valores que no existen', () => {
  assert.deepEqual(validarPropuestaAsistente(propuestaValida, estilos), propuestaValida);
  assert.deepEqual(validarRespuestaServidor(propuestaValida, estilos), propuestaValida);
  assert.equal(
    validarPropuestaAsistente({ ...propuestaValida, tipoDegradado: 'Extremo' }, estilos),
    null,
  );
  assert.equal(
    validarPropuestaAsistente({ ...propuestaValida, estiloBase: 'Estilo inventado' }, estilos),
    null,
  );
});

test('aplicar requiere una acción del usuario y no modifica la identidad ni el objeto original', () => {
  const formulario = {
    cliente: 'Cliente local',
    nombreDiseño: 'Mi corte',
    estiloBase: '',
    tipoDegradado: '',
    longitudSuperior: '',
    textura: '',
    diseñoLateral: '',
    terminacionNuca: '',
    estiloBarba: '',
    observaciones: 'Nota preexistente',
  };
  const aplicado = aplicarPropuestaAsistente(formulario, propuestaValida);
  assert.equal(formulario.estiloBase, '');
  assert.equal(aplicado.estiloBase, 'Mid Fade');
  assert.equal(aplicado.tipoDegradado, 'Bajo');
  assert.equal(aplicado.cliente, 'Cliente local');
  assert.equal(aplicado.nombreDiseño, 'Mi corte');
  assert.equal(aplicado.observaciones, 'Nota preexistente');
});

test('genera propuesta desde texto usando Gemini estructurado y no ejecuta escrituras de diseños', async () => {
  let solicitudGemini;
  const { fetchImpl, llamadas } = crearFetchMock(propuestaValida, (body) => {
    solicitudGemini = body;
  });
  const handler = createAsistenteHandler({ ...config, fetchImpl });
  const response = await handler(crearRequest({ modalidad: 'texto', texto: 'Quiero un fade bajo ondulado.' }));

  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).propuesta, propuestaValida);
  assert.equal(solicitudGemini.model, 'gemini-3.5-flash-lite');
  assert.equal(solicitudGemini.store, false);
  assert.equal(solicitudGemini.response_format.mime_type, 'application/json');
  assert.equal(solicitudGemini.generation_config.thinking_level, undefined);
  assert.equal(solicitudGemini.input[0].text.includes('Quiero un fade bajo ondulado.'), true);
  assert.equal(
    llamadas.some(({ url }) =>
      url.pathname.includes('disenos_corte') ||
      url.pathname.includes('hito3_confirmar_pago_simulado') ||
      url.pathname.includes('hito3_sincronizar_diseno')),
    false,
  );
  assert.deepEqual(
    llamadas.map(({ url }) => url.pathname),
    [
      '/auth/v1/user',
      '/rest/v1/rpc/hito3_obtener_mi_cliente',
      '/rest/v1/rpc/hito3_obtener_mi_barberia',
      '/rest/v1/estilos_base',
      '/v1beta/interactions',
    ],
  );
  const prompt = solicitudGemini.input[0].text;
  assert.equal(prompt.includes('Cliente de prueba'), false);
  assert.equal(prompt.includes('user-test-id'), false);
  assert.equal(prompt.includes('session-test-token'), false);
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), origen);
});

test('envía fotografía inline validada sin cargarla a Files API ni persistirla', async () => {
  let solicitudGemini;
  const { fetchImpl, llamadas } = crearFetchMock(propuestaValida, (body) => {
    solicitudGemini = body;
  });
  const handler = createAsistenteHandler({ ...config, fetchImpl });
  const bytes = Uint8Array.from([0xff, 0xd8, 0xff, 0xd9]);
  const response = await handler(crearRequest({
    modalidad: 'fotografia',
    texto: '',
    archivo: { mimeType: 'image/jpeg', dataBase64: Buffer.from(bytes).toString('base64') },
  }));

  assert.equal(response.status, 200);
  assert.equal(solicitudGemini.input[1].type, 'image');
  assert.equal(solicitudGemini.input[1].mime_type, 'image/jpeg');
  assert.equal(solicitudGemini.store, false);
  const entradaValidada = validarEntradaAsistente({
    modalidad: 'fotografia',
    texto: '',
    archivo: { mimeType: 'image/jpeg', dataBase64: Buffer.from(bytes).toString('base64') },
  });
  assert.equal(entradaValidada && Object.hasOwn(entradaValidada.archivo, 'bytes'), false);
  assert.equal(llamadas.some(({ url }) => url.pathname.includes('/files')), false);
});

test('envía audio inline validado y rechaza solicitudes sin formato de audio reconocido', async () => {
  let solicitudGemini;
  const { fetchImpl } = crearFetchMock(propuestaValida, (body) => {
    solicitudGemini = body;
  });
  const handler = createAsistenteHandler({ ...config, fetchImpl });
  const bytes = Uint8Array.from([0x49, 0x44, 0x33, 0x04, 0x00, 0x00]);
  const response = await handler(crearRequest({
    modalidad: 'audio',
    texto: '',
    archivo: { mimeType: 'audio/mpeg', dataBase64: Buffer.from(bytes).toString('base64') },
  }));

  assert.equal(response.status, 200);
  assert.equal(solicitudGemini.input[1].type, 'audio');
  assert.equal(solicitudGemini.input[1].mime_type, 'audio/mp3');
  assert.equal(
    validarEntradaAsistente({
      modalidad: 'audio',
      texto: '',
      archivo: { mimeType: 'audio/mpeg', dataBase64: Buffer.from('not audio').toString('base64') },
    }),
    null,
  );
});

test('rechaza solicitudes sin sesión con HTTP 401 antes de invocar servicios', async () => {
  let llamadas = 0;
  const handler = createAsistenteHandler({
    ...config,
    fetchImpl: async () => {
      llamadas += 1;
      throw new Error('No debe invocarse');
    },
  });
  const response = await handler(new Request('https://proyecto.example/functions/v1/asistente', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: origen },
    body: '{}',
  }));

  assert.equal(response.status, 401);
  assert.equal(llamadas, 0);
});

test('devuelve 401 ante un token inválido y responde OPTIONS sin cuerpo', async () => {
  const { fetchImpl } = crearFetchMock();
  const fetchConTokenInvalido = async (input, init) => {
    if (new URL(input).pathname === '/auth/v1/user') {
      return new Response('{}', { status: 401 });
    }
    return fetchImpl(input, init);
  };
  const handler = createAsistenteHandler({ ...config, fetchImpl: fetchConTokenInvalido });
  const invalida = await handler(crearRequest({ modalidad: 'texto', texto: 'Corte clásico.' }));
  assert.equal(invalida.status, 401);

  const preflight = await handler(new Request('https://proyecto.example/functions/v1/asistente', {
    method: 'OPTIONS',
    headers: { Origin: origen },
  }));
  assert.equal(preflight.status, 204);
  assert.equal(await preflight.text(), '');
});

test('bloquea respuestas mal formadas o con opciones no permitidas de Gemini', async () => {
  const { fetchImpl } = crearFetchMock('esto no es JSON');
  const handler = createAsistenteHandler({ ...config, fetchImpl });
  const response = await handler(crearRequest({ modalidad: 'texto', texto: 'Un corte corto.' }));
  assert.equal(response.status, 502);

  const propuestaInventada = { ...propuestaValida, textura: 'Rizada artificial' };
  const otroMock = crearFetchMock(propuestaInventada);
  const otroHandler = createAsistenteHandler({ ...config, fetchImpl: otroMock.fetchImpl });
  const otraRespuesta = await otroHandler(crearRequest({ modalidad: 'texto', texto: 'Un corte corto.' }));
  assert.equal(otraRespuesta.status, 502);
});

test('rechaza interacciones incompletas aunque tengan contenido de texto', async () => {
  const { fetchImpl } = crearFetchMock();
  const fetchConInteraccionIncompleta = async (input, init) => {
    if (new URL(input).pathname === '/v1beta/interactions') {
      return Response.json({
        status: 'incomplete',
        steps: [{
          type: 'model_output',
          content: [{ type: 'text', text: JSON.stringify(propuestaValida) }],
        }],
      });
    }
    return fetchImpl(input, init);
  };
  const handler = createAsistenteHandler({
    ...config,
    fetchImpl: fetchConInteraccionIncompleta,
  });
  const response = await handler(crearRequest({
    modalidad: 'texto',
    texto: 'Un corte clásico corto.',
  }));

  assert.equal(response.status, 502);
});

test('registra errores upstream sin guardar ni mostrar el prompt, mensaje o clave', async () => {
  const prompt = 'PROMPT_PRIVADO_DE_PRUEBA';
  const mensajeUpstream = 'MENSAJE_PRIVADO_DE_PRUEBA';
  const { fetchImpl } = crearFetchMock();
  const fetchConErrorGemini = async (input, init) => {
    if (new URL(input).pathname === '/v1beta/interactions') {
      return Response.json({
        error: {
          code: '429',
          message: `RESOURCE_EXHAUSTED: ${mensajeUpstream}`,
          details: [{
            fieldViolations: [{
              field: 'interaction.generation_config.max_output_tokens',
              description: prompt,
            }],
          }],
        },
      }, { status: 429 });
    }
    return fetchImpl(input, init);
  };
  const errores = [];
  const consoleErrorOriginal = console.error;
  console.error = (...args) => errores.push(args);

  let response;
  try {
    const handler = createAsistenteHandler({ ...config, fetchImpl: fetchConErrorGemini });
    response = await handler(crearRequest({ modalidad: 'texto', texto: prompt }));
  } finally {
    console.error = consoleErrorOriginal;
  }

  assert.equal(response.status, 503);
  assert.deepEqual(errores, [[
    'asistente_gemini_http_error',
    {
      model: 'gemini-3.1-flash-lite',
      httpStatus: 429,
      dailyQuotaExhausted: false,
      upstreamCode: 'HTTP_429',
      messageCategory: 'quota',
      topLevelKeys: ['error'],
      errorKeys: ['code', 'details', 'message'],
      fieldPaths: ['interaction.generation_config.max_output_tokens'],
    },
  ]]);
  const eventos = JSON.stringify(errores);
  assert.equal(eventos.includes(prompt), false);
  assert.equal(eventos.includes(mensajeUpstream), false);
  assert.equal(eventos.includes(config.geminiApiKey), false);
});

test('clasifica el HTTP 503 del proveedor sin registrar su mensaje bruto', async () => {
  const { fetchImpl } = crearFetchMock();
  const errores = [];
  const consoleErrorOriginal = console.error;
  console.error = (...args) => errores.push(args);
  let ahora = 1_000;
  let intentosGemini = 0;
  const fetchConServicioNoDisponible = async (input, init) => {
    if (new URL(input).pathname === '/v1beta/interactions') {
      intentosGemini += 1;
      return Response.json({
        error: { code: 'service_unavailable', message: 'Service temporarily unavailable.' },
      }, { status: 503 });
    }
    return fetchImpl(input, init);
  };

  let response;
  try {
    const handler = createAsistenteHandler({
      ...config,
      fetchImpl: fetchConServicioNoDisponible,
      nowImpl: () => ahora,
      sleepImpl: async (milliseconds) => {
        ahora += milliseconds;
      },
    });
    response = await handler(crearRequest({
      modalidad: 'texto',
      texto: 'Quiero un corte clásico corto.',
    }));
  } finally {
    console.error = consoleErrorOriginal;
  }

  assert.equal(response.status, 503);
  assert.equal(intentosGemini, 3);
  assert.equal(errores[0][1].upstreamCode, 'SERVICE_UNAVAILABLE');
  assert.equal(errores[0][1].messageCategory, 'provider_unavailable');
  assert.equal(JSON.stringify(errores).includes('Service temporarily unavailable.'), false);
});

test('usa el modelo de respaldo tras agotar el reintento HTTP 503 dentro del presupuesto', async () => {
  const { fetchImpl } = crearFetchMock();
  const esperas = [];
  const modelos = [];
  let ahora = 1_000;
  let intentosGemini = 0;
  const fetchConIntermitencia = async (input, init) => {
    if (new URL(input).pathname === '/v1beta/interactions') {
      intentosGemini += 1;
      modelos.push(JSON.parse(init.body).model);
      if (intentosGemini < 3) {
        return Response.json({ error: { code: 503, message: 'UNAVAILABLE' } }, { status: 503 });
      }
    }
    return fetchImpl(input, init);
  };
  const handler = createAsistenteHandler({
    ...config,
    fetchImpl: fetchConIntermitencia,
    nowImpl: () => ahora,
    sleepImpl: async (milliseconds) => {
      esperas.push(milliseconds);
      ahora += milliseconds;
    },
  });

  const response = await handler(crearRequest({
    modalidad: 'texto',
    texto: 'Quiero un corte clásico corto.',
  }));

  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).propuesta, propuestaValida);
  assert.equal(intentosGemini, 3);
  assert.deepEqual(esperas, [1_000]);
  assert.deepEqual(modelos, [
    'gemini-3.5-flash-lite',
    'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite',
  ]);
});

test('usa el modelo de respaldo sin reintentar un HTTP 429', async () => {
  const { fetchImpl } = crearFetchMock();
  const esperas = [];
  const modelos = [];
  let ahora = 1_000;
  let intentosGemini = 0;
  const fetchConLimite = async (input, init) => {
    if (new URL(input).pathname === '/v1beta/interactions') {
      intentosGemini += 1;
      modelos.push(JSON.parse(init.body).model);
      if (intentosGemini === 1) {
        return Response.json(
          { error: { code: 429, message: 'RESOURCE_EXHAUSTED' } },
          { status: 429, headers: { 'Retry-After': '7' } },
        );
      }
    }
    return fetchImpl(input, init);
  };
  const handler = createAsistenteHandler({
    ...config,
    fetchImpl: fetchConLimite,
    nowImpl: () => ahora,
    sleepImpl: async (milliseconds) => {
      esperas.push(milliseconds);
      ahora += milliseconds;
    },
  });

  const response = await handler(crearRequest({
    modalidad: 'texto',
    texto: 'Quiero un corte clásico corto.',
  }));

  assert.equal(response.status, 200);
  assert.equal(intentosGemini, 2);
  assert.deepEqual(esperas, []);
  assert.deepEqual(modelos, ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite']);
});

test('no reintenta un modelo cuando la respuesta indica cuota diaria agotada', async () => {
  const { fetchImpl } = crearFetchMock();
  const advertencias = [];
  const modelos = [];
  let ahora = 1_000;
  const fetchConCuotaDiaria = async (input, init) => {
    if (new URL(input).pathname === '/v1beta/interactions') {
      const modelo = JSON.parse(init.body).model;
      modelos.push(modelo);
      if (modelo === 'gemini-3.5-flash-lite') {
        return Response.json({
          error: {
            code: 429,
            status: 'RESOURCE_EXHAUSTED',
            message: 'Quota exceeded.',
            details: [{
              violations: [{
                quotaMetric: 'generate_requests_per_day_per_project_per_model',
              }],
            }],
          },
        }, { status: 429 });
      }
    }
    return fetchImpl(input, init);
  };
  const consoleWarnOriginal = console.warn;
  console.warn = (...args) => advertencias.push(args);
  let response;
  try {
    const handler = createAsistenteHandler({
      ...config,
      fetchImpl: fetchConCuotaDiaria,
      nowImpl: () => ahora,
      sleepImpl: async (milliseconds) => {
        ahora += milliseconds;
      },
    });
    response = await handler(crearRequest({
      modalidad: 'texto',
      texto: 'Quiero un corte clásico corto.',
    }));
  } finally {
    console.warn = consoleWarnOriginal;
  }

  assert.equal(response.status, 200);
  assert.deepEqual(modelos, ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite']);
  assert.equal(advertencias[0][1].dailyQuotaExhausted, true);
  assert.equal(ahora, 1_000);
});

test('respeta Retry-After al reintentar un HTTP 503', async () => {
  const { fetchImpl } = crearFetchMock();
  const esperas = [];
  let ahora = 1_000;
  let intentosGemini = 0;
  const fetchConRetryAfter = async (input, init) => {
    if (new URL(input).pathname === '/v1beta/interactions') {
      intentosGemini += 1;
      if (intentosGemini === 1) {
        return Response.json(
          { error: { code: 503, message: 'UNAVAILABLE' } },
          { status: 503, headers: { 'Retry-After': '7' } },
        );
      }
    }
    return fetchImpl(input, init);
  };
  const handler = createAsistenteHandler({
    ...config,
    fetchImpl: fetchConRetryAfter,
    nowImpl: () => ahora,
    sleepImpl: async (milliseconds) => {
      esperas.push(milliseconds);
      ahora += milliseconds;
    },
  });

  const response = await handler(crearRequest({
    modalidad: 'texto',
    texto: 'Quiero un corte clásico corto.',
  }));

  assert.equal(response.status, 200);
  assert.equal(intentosGemini, 2);
  assert.deepEqual(esperas, [7_000]);
});

test('reintenta fallos de transporte y no reintenta errores HTTP permanentes', async () => {
  const { fetchImpl } = crearFetchMock();
  const esperas = [];
  let ahora = 1_000;
  let intentosGemini = 0;
  const fetchConFalloDeTransporte = async (input, init) => {
    if (new URL(input).pathname === '/v1beta/interactions') {
      intentosGemini += 1;
      if (intentosGemini === 1) throw new TypeError('network failed');
    }
    return fetchImpl(input, init);
  };
  const handler = createAsistenteHandler({
    ...config,
    fetchImpl: fetchConFalloDeTransporte,
    nowImpl: () => ahora,
    sleepImpl: async (milliseconds) => {
      esperas.push(milliseconds);
      ahora += milliseconds;
    },
  });

  const response = await handler(crearRequest({
    modalidad: 'texto',
    texto: 'Quiero un corte clásico corto.',
  }));

  assert.equal(response.status, 200);
  assert.equal(intentosGemini, 2);
  assert.deepEqual(esperas, [1_000]);

  let intentosPermanentes = 0;
  const fetchConErrorPermanente = async (input, init) => {
    if (new URL(input).pathname === '/v1beta/interactions') {
      intentosPermanentes += 1;
      return Response.json({ error: { code: 401, message: 'Unauthenticated' } }, { status: 401 });
    }
    return fetchImpl(input, init);
  };
  const handlerConErrorPermanente = createAsistenteHandler({
    ...config,
    fetchImpl: fetchConErrorPermanente,
    nowImpl: () => ahora,
    sleepImpl: async () => assert.fail('No debe esperar ante un error permanente.'),
  });
  const respuestaPermanente = await handlerConErrorPermanente(crearRequest({
    modalidad: 'texto',
    texto: 'Quiero un corte clásico corto.',
  }));

  assert.equal(respuestaPermanente.status, 502);
  assert.equal(intentosPermanentes, 1);
});

test('limita el reintento y el failover cuando Retry-After excede el presupuesto', async () => {
  const { fetchImpl } = crearFetchMock();
  const esperas = [];
  let ahora = 1_000;
  let intentosGemini = 0;
  const fetchSiempre503 = async (input, init) => {
    if (new URL(input).pathname === '/v1beta/interactions') {
      intentosGemini += 1;
      return Response.json(
        { error: { code: 503, message: 'UNAVAILABLE' } },
        { status: 503 },
      );
    }
    return fetchImpl(input, init);
  };
  const handler = createAsistenteHandler({
    ...config,
    fetchImpl: fetchSiempre503,
    nowImpl: () => ahora,
    sleepImpl: async (milliseconds) => {
      esperas.push(milliseconds);
      ahora += milliseconds;
    },
  });
  const response = await handler(crearRequest({
    modalidad: 'texto',
    texto: 'Quiero un corte clásico corto.',
  }));

  assert.equal(response.status, 503);
  assert.equal(intentosGemini, 3);
  assert.deepEqual(esperas, [1_000]);

  intentosGemini = 0;
  const fetchConRetryAfterLargo = async (input, init) => {
    if (new URL(input).pathname === '/v1beta/interactions') {
      intentosGemini += 1;
      return Response.json(
        { error: { code: 503, message: 'UNAVAILABLE' } },
        { status: 503, headers: { 'Retry-After': '121' } },
      );
    }
    return fetchImpl(input, init);
  };
  const handlerConRetryAfterLargo = createAsistenteHandler({
    ...config,
    fetchImpl: fetchConRetryAfterLargo,
    nowImpl: () => ahora,
    sleepImpl: async () => assert.fail('No debe exceder el límite total de tiempo.'),
  });
  const respuestaConRetryAfterLargo = await handlerConRetryAfterLargo(crearRequest({
    modalidad: 'texto',
    texto: 'Quiero un corte clásico corto.',
  }));

  assert.equal(respuestaConRetryAfterLargo.status, 503);
  assert.equal(intentosGemini, 2);
});

test('cierra el presupuesto de reintentos antes del límite de ejecución de Supabase', async () => {
  const { fetchImpl } = crearFetchMock();
  let ahora = 1_000;
  let intentosGemini = 0;
  const fetchLento = async (input, init = {}) => {
    if (new URL(input).pathname === '/v1beta/interactions') {
      intentosGemini += 1;
      assert.equal(init.signal instanceof AbortSignal, true);
      ahora += 74_000;
      return Response.json({ error: { code: 503, message: 'UNAVAILABLE' } }, { status: 503 });
    }
    return fetchImpl(input, init);
  };
  const handler = createAsistenteHandler({
    ...config,
    fetchImpl: fetchLento,
    nowImpl: () => ahora,
    sleepImpl: async () => assert.fail('No debe iniciar otro intento sin presupuesto suficiente.'),
  });

  const response = await handler(crearRequest({
    modalidad: 'texto',
    texto: 'Quiero un corte clásico corto.',
  }));

  assert.equal(response.status, 503);
  assert.equal(intentosGemini, 1);
});

test('rechaza formato, firma y longitud no válidos antes de llamar a Gemini', async () => {
  const { fetchImpl, llamadas } = crearFetchMock();
  const handler = createAsistenteHandler({ ...config, fetchImpl });
  const response = await handler(crearRequest({
    modalidad: 'fotografia',
    texto: '',
    archivo: { mimeType: 'image/jpeg', dataBase64: Buffer.from('archivo falso').toString('base64') },
  }));
  assert.equal(response.status, 400);
  assert.equal(llamadas.some(({ url }) => url.pathname === '/v1beta/interactions'), false);

  const textoLargo = await handler(crearRequest({ modalidad: 'texto', texto: 'x'.repeat(2001) }));
  assert.equal(textoLargo.status, 400);

  const imagenExcedida = validarEntradaAsistente({
    modalidad: 'fotografia',
    texto: '',
    archivo: {
      mimeType: 'image/jpeg',
      dataBase64: 'A'.repeat(Math.ceil((5 * 1024 * 1024) / 3) * 4 + 4),
    },
  });
  assert.equal(imagenExcedida, null);
});

test('rechaza perfiles que no sean de cliente y orígenes no autorizados', async () => {
  const fetchImpl = async (input) => {
    const url = new URL(input);
    if (url.pathname === '/auth/v1/user') return Response.json({ id: 'barberia-test' });
    if (url.pathname === '/rest/v1/rpc/hito3_obtener_mi_cliente') {
      return Response.json([{ id_cliente: 'cliente-test-id', nombre: 'Cliente de prueba' }]);
    }
    if (url.pathname === '/rest/v1/rpc/hito3_obtener_mi_barberia') {
      return Response.json([{ id_barberia: 'barberia-test-id', nombre: 'Barbería de prueba' }]);
    }
    throw new Error('No debe invocarse');
  };
  const handler = createAsistenteHandler({ ...config, fetchImpl });
  const cuentaBarberia = await handler(crearRequest({ modalidad: 'texto', texto: 'Corte clásico.' }));
  assert.equal(cuentaBarberia.status, 403);

  const origenNoPermitido = await handler(crearRequest(
    { modalidad: 'texto', texto: 'Corte clásico.' },
    { Origin: 'https://sitio-no-autorizado.example' },
  ));
  assert.equal(origenNoPermitido.status, 403);
});
