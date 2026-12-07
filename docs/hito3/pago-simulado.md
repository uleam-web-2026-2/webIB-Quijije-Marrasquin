# Módulo de pago simulado — Hito 3

## Alcance e implementación

`modulo-pago/` es un proyecto TypeScript/Lit independiente. `npm run build` en esa carpeta produce una demo ficticia en `dist/index.html` y el módulo ES `dist/modulo-pago.js`. La aplicación principal (`src/moduloPago.ts`) carga el módulo bajo demanda con `<script type="module">`, solo para un envío cliente `Aceptado`, con costo mayor que cero y pago `Pendiente`.

El módulo acepta los atributos `monto`, `pedido`, `cupon` y el indicador opcional `elegible`. `BIENVENIDA10` descuenta 10 % con redondeo a centavos; un código no reconocido no descuenta. La tarjeta ficticia `4242 4242 4242 4242` simula aprobación, `4000 0000 0000 0002` simula rechazo y cualquier otro número se rechaza. No se conectan pasarelas ni se procesan cobros.

El formulario valida longitud del número, vencimiento y código. Los campos se limpian antes de cualquier espera de conexión o procesamiento; los datos de tarjetas ficticias nunca se envían a Supabase ni se incluyen en eventos. `pago-completado` emite `{ pedido, monto, moneda: 'USD', cupon, referencia }`; la referencia UUID es única para la simulación y necesaria para la solicitud idempotente. El contrato de ambos eventos está descrito en `docs/hito3_hoja.md` §5.

En la aplicación principal, el formulario solo se presenta con estado de conexión disponible y el módulo solicita una validación de sesión a Supabase antes de simular; la RPC vuelve a validar la sesión al confirmar. `navigator.onLine` es una señal adicional, no la prueba final de conectividad. Si falla el chequeo Auth o la RPC, no se marca el envío como `Pagado` y se conserva la referencia para poder reintentar idempotentemente.

La aplicación principal extrae `ref=tiktok` para conservar `BIENVENIDA10` en `localStorage`; `ref=prueba` ofrece el mismo cupón y un marcador visible `data-cupon` para la comprobación automática sin sesión. La migración 005 registra el origen, las fechas disponibles y la primera conversión únicamente cuando Supabase confirma un pago aceptado con el cupón; no registra una propuesta ni una intención de pago como conversión.

## Autoridad del servidor y datos

`src/lib/negocioSupabase.ts` llama `hito3_confirmar_pago_simulado(p_id_envio, p_referencia_pago, p_cupon)`. No transmite el monto declarado por el navegador. La migración `docs/hito3/migraciones/003_pago_simulado.sql` comprueba la identidad, el rol cliente, propiedad del diseño, aceptación, costo positivo, cupón e idempotencia; calcula el monto desde el costo del envío y solo entonces marca `Pagado`.

La RPC no mueve dinero. El módulo estático que emite un evento de aprobación no demuestra un cobro real y no se debe usar para cobrar servicios. Una repetición con la misma referencia y los mismos datos devuelve el envío ya confirmado; referencias diferentes no pueden volver a marcar el envío como pagado. No se habilita el flujo offline.

Según confirmación del responsable, las migraciones 001, 002 y 003 se ejecutaron manualmente y la migración correctiva 004 se aplicó posteriormente. La prueba real de envío confirmó que la corrección del SQLSTATE 42702 permitió enviar el diseño. No volver a ejecutar estas migraciones.

## Resultado manual reportado

El responsable informa que creó una cuenta de prueba para Barbería El Patrón — Manta, la vinculó al registro existente y configuró un costo simulado de USD 10.00. Con la cuenta de Carlos se envió `Mi corte R7`; la cuenta de barbería aceptó el envío y, al volver a la cuenta cliente, se completó el pago simulado:

| Dato | Resultado informado |
|---|---|
| Estado del envío | `Aceptado` |
| Costo simulado | USD 10.00 |
| Estado del pago | `Pagado` |
| Monto confirmado | USD 9.00 |
| Cupón | `BIENVENIDA10` (10 %) |
| Referencia de simulación | `8cf5f058-5f24-4d8c-b19b-35c617fad5d8` |

El responsable informa además que ejecutó la consulta SQL de solo lectura y obtuvo una fila para la referencia, con `pago_correcto = true` y los valores anteriores. No se accedió directamente al proyecto desde esta sesión. Son resultados de una simulación académica, no de un cobro real.

### Verificar persistencia en Supabase

Ejecutar en SQL Editor. La consulta solo lee los campos del envío y no selecciona datos de cuenta ni de tarjeta. Se espera una fila, `filas_con_referencia = 1` y `monto_coincide_con_cupon = true`.

```sql
SELECT
  count(*) OVER () AS filas_con_referencia,
  e.id_envio,
  d.nombre_diseno,
  b.nombre AS barberia,
  e.estado_envio,
  e.costo_servicio,
  e.estado_pago,
  e.monto_pagado,
  e.cupon_aplicado,
  e.referencia_pago,
  (
    e.estado_envio = 'Aceptado'
    AND e.costo_servicio = 10.00
    AND e.estado_pago = 'Pagado'
    AND e.monto_pagado = 9.00
    AND e.cupon_aplicado = 'BIENVENIDA10'
    AND e.monto_pagado = pg_catalog.round(e.costo_servicio * 0.90, 2)
  ) AS monto_coincide_con_cupon
FROM public.envios_diseno AS e
JOIN public.disenos_corte AS d
  ON d.id_diseno = e.id_diseno
JOIN public.barberias AS b
  ON b.id_barberia = e.id_barberia
WHERE e.referencia_pago =
  '8cf5f058-5f24-4d8c-b19b-35c617fad5d8'::uuid;
```

### Verificaciones manuales e idempotencia

**Idempotencia por SQL:** la solicitud original ya no estaba disponible en Network. El responsable ejecutó la prueba alternativa de abajo desde SQL Editor, en una transacción con `ROLLBACK`, y reportó `filas_con_referencia = 1` y `pago_sigue_igual = true`. Esto confirma que la RPC devolvió el pago existente sin dejar cambios persistentes en la prueba SQL. La autenticación se simula localmente en la sesión SQL con el usuario propietario del diseño y el rol PostgreSQL `authenticated`; no se necesitan tokens y no se modifica RLS. **No se repitió la solicitud por HTTP ni se validó nuevamente un JWT por la API.**

Primero, confirma en SQL Editor que la función desplegada conserva firma, `SECURITY DEFINER`, configuración de `search_path`, permisos y condiciones idempotentes. Se espera una fila, `authenticated_execute = true`, `anon_execute = false`, `security_definer = true`, `search_path_vacio = true`, `misma_solicitud_devuelve_pago_existente = true` y `otra_referencia_se_rechaza = true`.

```sql
WITH objetivo AS (
  SELECT pg_catalog.to_regprocedure(
    'public.hito3_confirmar_pago_simulado(uuid,uuid,text)'
  ) AS oid
)
SELECT
  objetivo.oid::regprocedure AS firma,
  p.prosecdef AS security_definer,
  COALESCE(p.proconfig @> ARRAY['search_path=""']::text[], false)
    AS search_path_vacio,
  pg_catalog.has_function_privilege(
    'authenticated', objetivo.oid, 'EXECUTE'
  ) AS authenticated_execute,
  pg_catalog.has_function_privilege(
    'anon', objetivo.oid, 'EXECUTE'
  ) AS anon_execute,
  COALESCE((
    SELECT pg_catalog.bool_or(
      acl.grantee = 0 AND acl.privilege_type = 'EXECUTE'
    )
    FROM pg_catalog.aclexplode(
      COALESCE(p.proacl, pg_catalog.acldefault('f', p.proowner))
    ) AS acl
  ), false) AS public_execute,
  COALESCE(
    pg_catalog.strpos(
      p.prosrc,
      'envio_actual.estado_pago = ''Pagado'''
    ) > 0
    AND pg_catalog.strpos(
      p.prosrc,
      'envio_actual.referencia_pago = p_referencia_pago'
    ) > 0
    AND pg_catalog.strpos(
      p.prosrc,
      'envio_actual.cupon_aplicado IS NOT DISTINCT FROM cupon_validado'
    ) > 0
    AND pg_catalog.strpos(
      p.prosrc,
      'envio_actual.monto_pagado = total_calculado'
    ) > 0,
    false
  ) AS misma_solicitud_devuelve_pago_existente,
  COALESCE(
    pg_catalog.strpos(
      p.prosrc,
      'Este envío ya tiene un pago simulado confirmado con otra referencia.'
    ) > 0,
    false
  ) AS otra_referencia_se_rechaza
FROM objetivo
LEFT JOIN pg_catalog.pg_proc AS p
  ON p.oid = objetivo.oid;
```

Si la firma no aparece o algún resultado difiere, **no ejecutes la prueba**. Si `public_execute` aparece `true`, detente y revisa los permisos antes de continuar.

Si el preflight coincide con lo esperado, ejecuta el siguiente bloque completo. El bloque comprueba que la referencia sigue asociada al envío aceptado de `Mi corte R7`, obtiene el usuario cliente propietario desde las relaciones existentes, prepara el contexto de la sesión SQL y comprueba la respuesta de la RPC. `ROLLBACK` es intencional: no lo sustituyas por `COMMIT`.

```sql
BEGIN;

DO $preflight_idempotencia$
DECLARE
  v_referencia CONSTANT UUID :=
    '8cf5f058-5f24-4d8c-b19b-35c617fad5d8';
  v_funcion OID := pg_catalog.to_regprocedure(
    'public.hito3_confirmar_pago_simulado(uuid,uuid,text)'
  );
  v_security_definer BOOLEAN;
  v_config TEXT[];
  v_codigo TEXT;
  v_pago RECORD;
BEGIN
  IF v_funcion IS NULL THEN
    RAISE EXCEPTION 'No existe la firma esperada de la RPC.';
  END IF;

  SELECT p.prosecdef, p.proconfig, p.prosrc
    INTO v_security_definer, v_config, v_codigo
  FROM pg_catalog.pg_proc AS p
  WHERE p.oid = v_funcion;

  IF NOT v_security_definer
    OR v_config IS NULL
    OR NOT ('search_path=""' = ANY (v_config))
  THEN
    RAISE EXCEPTION
      'La RPC no conserva SECURITY DEFINER o search_path vacío; se cancela.';
  END IF;

  IF NOT pg_catalog.has_function_privilege(
      'authenticated', v_funcion, 'EXECUTE'
    )
    OR pg_catalog.has_function_privilege('anon', v_funcion, 'EXECUTE')
  THEN
    RAISE EXCEPTION
      'Los permisos de authenticated/anon no coinciden con lo esperado.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM pg_catalog.aclexplode(
      COALESCE(
        (SELECT p.proacl FROM pg_catalog.pg_proc AS p WHERE p.oid = v_funcion),
        pg_catalog.acldefault(
          'f',
          (SELECT p.proowner FROM pg_catalog.pg_proc AS p WHERE p.oid = v_funcion)
        )
      )
    ) AS acl
    WHERE acl.grantee = 0
      AND acl.privilege_type = 'EXECUTE'
  ) THEN
    RAISE EXCEPTION
      'PUBLIC tiene EXECUTE sobre la RPC; se cancela la prueba.';
  END IF;

  IF pg_catalog.strpos(
       v_codigo,
       'envio_actual.estado_pago = ''Pagado'''
     ) = 0
    OR pg_catalog.strpos(
       v_codigo,
       'envio_actual.referencia_pago = p_referencia_pago'
     ) = 0
    OR pg_catalog.strpos(
       v_codigo,
       'envio_actual.cupon_aplicado IS NOT DISTINCT FROM cupon_validado'
     ) = 0
    OR pg_catalog.strpos(
       v_codigo,
       'envio_actual.monto_pagado = total_calculado'
     ) = 0
    OR pg_catalog.strpos(
       v_codigo,
       'Este envío ya tiene un pago simulado confirmado con otra referencia.'
     ) = 0
  THEN
    RAISE EXCEPTION
      'La función no contiene las condiciones idempotentes esperadas.';
  END IF;

  SELECT
    e.id_envio,
    e.estado_envio,
    e.costo_servicio,
    e.estado_pago,
    e.monto_pagado,
    e.cupon_aplicado,
    e.referencia_pago,
    c.usuario_id
    INTO STRICT v_pago
  FROM public.envios_diseno AS e
  JOIN public.disenos_corte AS d
    ON d.id_diseno = e.id_diseno
  JOIN public.clientes AS c
    ON c.id_cliente = d.id_cliente
  JOIN public.barberias AS b
    ON b.id_barberia = e.id_barberia
  WHERE e.referencia_pago = v_referencia
    AND d.nombre_diseno = 'Mi corte R7'
    AND b.nombre ILIKE '%El%Patr%';

  IF v_pago.usuario_id IS NULL
    OR v_pago.estado_envio IS DISTINCT FROM 'Aceptado'
    OR v_pago.costo_servicio IS DISTINCT FROM 10.00
    OR v_pago.estado_pago IS DISTINCT FROM 'Pagado'
    OR v_pago.monto_pagado IS DISTINCT FROM 9.00
    OR v_pago.cupon_aplicado IS DISTINCT FROM 'BIENVENIDA10'
    OR v_pago.referencia_pago IS DISTINCT FROM v_referencia
    OR v_pago.monto_pagado IS DISTINCT FROM
      pg_catalog.round(v_pago.costo_servicio * 0.90, 2)
  THEN
    RAISE EXCEPTION
      'El pago no coincide con los datos reportados; no se repetirá.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM auth.users AS u
    WHERE u.id = v_pago.usuario_id
  ) OR EXISTS (
    SELECT 1
    FROM public.barberias AS b
    WHERE b.usuario_id = v_pago.usuario_id
  ) THEN
    RAISE EXCEPTION
      'El propietario no es una cuenta Auth de cliente exclusiva; se cancela.';
  END IF;

  PERFORM pg_catalog.set_config(
    'request.jwt.claim.sub', v_pago.usuario_id::text, true
  );
  PERFORM pg_catalog.set_config(
    'request.jwt.claims',
    pg_catalog.jsonb_build_object(
      'sub', v_pago.usuario_id::text,
      'role', 'authenticated'
    )::text,
    true
  );
  PERFORM pg_catalog.set_config(
    'hito3.test_envio_id', v_pago.id_envio::text, true
  );
  PERFORM pg_catalog.set_config(
    'hito3.test_usuario_id', v_pago.usuario_id::text, true
  );

  IF auth.uid() IS DISTINCT FROM v_pago.usuario_id THEN
    RAISE EXCEPTION 'auth.uid() no coincide con el propietario del envío.';
  END IF;
END
$preflight_idempotencia$;

SET LOCAL ROLE authenticated;

SELECT
  current_user = 'authenticated' AS rol_authenticated,
  auth.uid() = current_setting('hito3.test_usuario_id', true)::uuid
    AS contexto_es_propietario;

SELECT
  pago.id_envio,
  pago.estado_pago,
  pago.monto_pagado,
  pago.cupon_aplicado,
  pago.referencia_pago
FROM public.hito3_confirmar_pago_simulado(
  current_setting('hito3.test_envio_id', true)::uuid,
  '8cf5f058-5f24-4d8c-b19b-35c617fad5d8'::uuid,
  'BIENVENIDA10'
) AS pago;

SELECT
  count(*) AS filas_con_referencia,
  pg_catalog.bool_and(
    e.estado_pago = 'Pagado'
    AND e.monto_pagado = 9.00
    AND e.cupon_aplicado = 'BIENVENIDA10'
    AND e.referencia_pago =
      '8cf5f058-5f24-4d8c-b19b-35c617fad5d8'::uuid
  ) AS pago_sigue_igual
FROM public.envios_diseno AS e
WHERE e.referencia_pago =
  '8cf5f058-5f24-4d8c-b19b-35c617fad5d8'::uuid;

ROLLBACK;
```

El resultado esperado es `rol_authenticated = true`, `contexto_es_propietario = true`, una fila devuelta por la RPC con los mismos valores y, en la comprobación final, `filas_con_referencia = 1` y `pago_sigue_igual = true`. El `ROLLBACK` revierte cualquier cambio de la transacción y también restaura el rol y los ajustes locales de autenticación. Si el editor se detiene por un error antes de la última sentencia, ejecuta `ROLLBACK;` por separado antes de continuar.

Este bloque simula `auth.uid()` dentro de SQL Editor, bajo control de una sesión administrativa; **no** fabrica ni valida un JWT y no debe usarse desde la aplicación ni por una sesión cliente. No desactiva RLS, cambia permisos ni modifica datos de forma permanente.

**Pago rechazado (reporte previo):** se había informado que el diseño `Rechazado` probó la tarjeta ficticia de rechazo. El módulo mostró el rechazo, limpió los campos y no cambió el estado del envío. La consulta de solo lectura en Supabase devolvió:

| Dato | Resultado informado |
|---|---|
| Diseño | `Rechazado` |
| Barbería | Barbería El Patrón |
| Estado del envío | `Aceptado` |
| Costo del servicio | USD 10.00 |
| Estado del pago | `Pendiente` |
| Monto pagado | `NULL` |
| Cupón aplicado | `NULL` |
| Referencia de pago | `NULL` |
| Resultado | `rechazo_correcto = true` |

Ese registro describe el estado inmediatamente después del rechazo en la verificación previa. En la validación de producción documentada más adelante se usó un envío preexistente ya aceptado y, tras observar el rechazo, una aprobación separada dejó ese mismo envío pagado. No representa un intento de cobro real. Para reproducir la consulta de verificación, reemplaza el UUID del envío:

```sql
SELECT
  e.id_envio,
  d.nombre_diseno,
  e.estado_envio,
  e.costo_servicio,
  e.estado_pago,
  e.monto_pagado,
  e.cupon_aplicado,
  e.referencia_pago
FROM public.envios_diseno AS e
JOIN public.disenos_corte AS d
  ON d.id_diseno = e.id_diseno
WHERE e.id_envio = '<UUID_DEL_ENVIO_DE_PRUEBA>'::uuid;
```

Inmediatamente después de un rechazo y antes de cualquier aprobación posterior, el resultado esperado es `Aceptado`, `Pendiente` y `NULL` en `monto_pagado`, `cupon_aplicado` y `referencia_pago`.

## Publicación independiente en Render

Los sitios independientes están publicados:

- Aplicación: <https://corte-ideal.onrender.com>
- Módulo: <https://corte-ideal-pago.onrender.com>
- Recurso ES: <https://corte-ideal-pago.onrender.com/modulo-pago.js>

Las tres rutas respondieron HTTP 200 por HTTPS. `render.yaml` configura
`VITE_MODULO_PAGO_URL` con el recurso independiente y restringe
`Access-Control-Allow-Origin` a `https://corte-ideal.onrender.com`. La respuesta
actual del JavaScript incluye ese encabezado; desde la app se comprobó `fetch`
y la importación del elemento web.

En una sesión aislada de producción, la demo independiente emitió
`pago-completado` con el monto ficticio de USD 22,50 tras aplicar
`BIENVENIDA10`, y `pago-rechazado` con la tarjeta ficticia de rechazo. Los
campos se limpiaron y los eventos no incluyeron datos de tarjeta. Esta prueba
no realizó autenticación, envío, RPC ni escritura en Supabase.

En local, la demo independiente usa `http://127.0.0.1:4174/`. Para probar la integración con la aplicación compilada, configurar `VITE_MODULO_PAGO_URL=http://127.0.0.1:4174/modulo-pago.js`; el servidor Vite del módulo permite CORS a los orígenes locales de desarrollo/preview. `.env.local` está ignorado por Git y contiene esa URL solo para las pruebas locales de esta copia; sus valores de Supabase no deben compartirse. El Service Worker de la aplicación no guarda el módulo en Cache Storage.

## Verificación y límites

### Validación adicional en producción (2026-06-12)

La prueba se hizo desde una sesión autenticada de cliente, en la aplicación publicada, sobre un envío preexistente de `Rechazado` que ya estaba `Aceptado` por Barbería El Patrón y tenía un costo de USD 10.00. No se creó un envío nuevo ni se repitió la aceptación o fijación del precio desde una cuenta de barbería.

| Acción | Resultado observado |
|---|---|
| Tarjeta ficticia rechazada | La interfaz mostró el rechazo y limpió los campos. En ese momento el envío siguió `Aceptado`/`Pendiente`; no se llamó a la RPC de confirmación. |
| Tarjeta ficticia aprobada y cupón | La RPC de confirmación respondió HTTP 200; el envío quedó `Pagado` por USD 9.00 con `BIENVENIDA10` y referencia `95706e69-49b8-4246-a7b7-1610c0dff342`. No hubo un cobro real. |
| Persistencia | La lectura de solo lectura de Supabase respondió HTTP 200 y devolvió una fila para la referencia con el estado, monto y cupón esperados. Una recarga de la aplicación también respondió HTTP 200 y conservó `Pagado`. |
| Repetición idempotente | Repetir la misma RPC con la misma referencia respondió HTTP 200 con el mismo estado y monto; la lectura posterior continuó mostrando una sola fila. |
| Datos de tarjeta | El payload de confirmación solo incluyó `p_id_envio`, `p_referencia_pago` y `p_cupon`; no contenía campos de tarjeta. No se encontraron números ni nombres de campos de tarjeta en `localStorage`. |
| Conversión y atribución | La lectura protegida por RLS respondió HTTP 200 y encontró la conversión asociada al envío, al cupón y a una fecha de conversión. La cuenta ya existía: su origen permaneció `no_disponible` y sin fecha de llegada; `?ref=tiktok` no reescribió la atribución histórica. |
| Google Analytics | El consentimiento estaba desactivado; no se enviaron eventos a GA. |

No se registraron tiempos de respuesta. Estos resultados no prueban un flujo nuevo cliente → barbería ni la aceptación/precio por una sesión de barbería, ni atribución nueva a TikTok. La simulación no procesa pagos reales.

| Comprobación | Estado |
|---|---|
| `npm run check` de la aplicación principal | Aprobado en esta validación: cero errores y cero advertencias. |
| `npm run build` de la aplicación principal | Aprobado en esta validación; Vite generó el build de producción. |
| `npm run test:analitica` y `npm run test:tracking` | Aprobados: 3 pruebas de analítica y 3 de atribución/cupón. |
| `npm --prefix modulo-pago test` | Aprobado: incluye TypeScript, build y comprobaciones de aprobación/rechazo, elegibilidad, conexión, moneda, eventos, referencias, cupón, total y limpieza de datos. |
| Previews locales `4173` y `4174` | Verificados por HTTP en una comprobación anterior: ambas páginas y `modulo-pago.js` respondieron 200; el módulo permitió el origen `http://127.0.0.1:4173`. |
| Referidos `?ref=tiktok` y `?ref=prueba` | Implementados: ambos ofrecen `BIENVENIDA10`; `?ref=prueba` muestra además un elemento visible con `data-cupon` antes del inicio de sesión. Pruebas unitarias comprueban el código, el origen normalizado y la persistencia de la primera llegada. |
| Flujo nuevo cliente → aceptación de barbería → pago | Parcial: se verificó el pago de un envío ya aceptado; no se hizo un nuevo envío ni se inició sesión como barbería en esta ronda. |
| Persistencia en Supabase | Verificada directamente en producción: HTTP 200 y una fila para la referencia documentada en la sección anterior. |
| Repetición idempotente de la RPC | Verificada por repetición HTTP de la misma referencia; devolvió HTTP 200 con el mismo pago y siguió habiendo una fila. |
| Rechazo de tarjeta ficticia | Verificado en la interfaz: campos limpiados, sin RPC de confirmación y estado pendiente sin cambios en el momento del rechazo. Después, una aprobación separada pagó ese mismo envío. |
| Tratamiento de datos de tarjeta | No se incluyeron campos de tarjeta en la RPC ni se hallaron datos de tarjeta en `localStorage`. |
| Analítica externa | GA no se probó con consentimiento habilitado; permaneció desactivado y no se enviaron eventos. La conversión de Supabase sí se leyó mediante la ruta protegida por RLS. |
| Indisponibilidad del microfrontend | Al reportarse el error de carga, los puertos 4173 y 4174 no aceptaban conexiones. La variable `VITE_MODULO_PAGO_URL` estaba presente y coincidía con el recurso local esperado; se reiniciaron ambos previews. La recuperación se verificó por HTTP y CORS en esta sesión. |
| Visualización de `Pagado` en una cuenta barbería | No se reportó una comprobación del estado pagado desde esa cuenta. |
| CORS y URL pública de Render | Comprobados: el header coincide con el origen principal, `fetch` responde y el custom element se importa desde la app. |
| Demo de pago pública con datos ficticios | Aprobación, rechazo, cupón y limpieza de campos comprobados; no equivale a una confirmación de pago en Supabase. |
| Auditoría axe de la interfaz nueva | Pendiente de ejecutar la auditoría con navegador/auditoría configurada. |

Las migraciones 001–004 se reportaron aplicadas previamente. La comprobación idempotente mediante SQL corresponde a una verificación anterior; en esta ronda también se repitió la misma RPC por HTTP y se observó HTTP 200 con una sola fila persistida. Ninguno de estos resultados representa un cobro real.

### Capturas de evidencia

No se guardaron capturas válidas de la comprobación de pago del 2026-06-12. Los intentos de `pago-01-confirmacion-cliente.png` y `pago-04-rechazo-tarjeta-ficticia.png` resultaron en imágenes en blanco, por lo que no se consideran evidencia ni se publican. La copia en blanco de `pago-01-confirmacion-cliente.png` se inspeccionó y eliminó el 2026-12-06. Las capturas legibles del rechazo y del estado pagado siguen pendientes.

Cuando se capturen, no incluir credenciales, correos, encabezados de autorización ni datos de tarjeta:

- `pago-00-aceptacion-barberia.png` — envío `Mi corte R7` aceptado en el panel de barbería.
- `pago-01-confirmacion-cliente.png` — estado `Pagado`, monto USD 9.00, cupón y referencia en la cuenta de Carlos.
- `pago-02-persistencia-supabase.png` — resultado de la consulta de persistencia con una fila y `pago_correcto = true`.
- `pago-03-idempotencia-sql-rollback.png` — resultados de la repetición de la RPC y `pago_sigue_igual = true` tras el `ROLLBACK`; no captures IDs de Auth. No representa replay HTTP.
- `pago-04-rechazo-tarjeta-ficticia.png` — mensaje de rechazo en el diseño `Rechazado`, con los campos ficticios fuera de la captura.
- `pago-05-rechazo-sin-cambios-supabase.png` — consulta del diseño `Rechazado` con estado de pago pendiente y campos de confirmación nulos.

### Validación de analítica y nuevo envío (2026-12-06)

La aplicación de producción se abrió con `?ref=tiktok` en una sesión ya autenticada de cliente. No se repitieron las pruebas de pago aprobadas anteriormente.

| Comprobación | Resultado observado |
|---|---|
| Atribución de la visita | La aplicación reconoció `ref=tiktok`, mostró `BIENVENIDA10` disponible y añadió `referral_visit` con `source=tiktok` a `dataLayer`. Esto no modifica retroactivamente la atribución de una cuenta ya registrada. |
| Eventos del diseño y del envío | `dataLayer` registró `design_saved` (dos veces), `design_finalized` y `submission_created` con estado `Recibido`. La presencia en `dataLayer` no demuestra que Google haya recibido los eventos. |
| Entrega a Google Analytics | La primera inspección del navegador registró POST a `google-analytics.com/g/collect` terminados en `net::ERR_ABORTED`/estado 0. Después, las capturas aportadas del informe de Google Analytics mostraron siete nombres de evento paginados: `user_engagement` (4), `design_saved` (2), `referral_visit` (2), `design_finalized` (1), `simulated_payment...` (1), `submission_created` (1) y `submission_decision` (1). Esto confirma datos agregados visibles en el informe; el nombre del evento de pago aparece truncado y el informe no muestra el parámetro `source=tiktok`. El consentimiento utilizado durante la inspección automatizada se retiró al terminar y quedó desmarcado. |
| Nuevo diseño sintético | `QA Funnel TikTok 2026-12-06` quedó finalizado y sincronizado con Supabase; se envió a Barbería El Patrón. Las capturas aportadas muestran primero `Recibido`, después `Aceptado` con costo configurado de USD 10.00 y finalmente `Pagado` por USD 9.00 con `BIENVENIDA10`. |
| Decisión de barbería y pago | La captura del panel de barbería muestra la aceptación y el precio; la captura cliente muestra el estado pagado. La captura de Analytics muestra `submission_decision` (1). No se repitió la operación. No se consultó Supabase nuevamente para verificar la fila de conversión de este envío concreto. |
| Evento de registro y cupón | No se generó `account_created`, porque la cuenta usada ya existía. No hay un evento separado `coupon_applied`; el dato `coupon_applied` forma parte de `simulated_payment_confirmed`. |
| Migración 005 | `hito3_eventos_conversion` y una política RLS aparecen en el Table Editor de producción. En la inspección previa a la aceptación/pago, la tabla mostraba tres registros con origen `no_disponible` y `fecha_llegada` nula. Es coherente con cuentas históricas sin atribución inicial; `?ref=tiktok` no reescribe esos datos. No se volvió a ejecutar la migración. La conversión del pago anterior continúa documentada en la validación previa; no se leyó de nuevo la fila tras el pago de este envío. |

Las capturas de Analytics respaldan que hay eventos en el informe agregado, aunque no permiten verificar el valor `source=tiktok` ni asociar cada conteo a una sola sesión. `user_engagement` es un evento automático de Google Analytics; el nombre completo del evento `simulated_payment...` no es legible en la captura y no se infiere su sufijo.

| Validación automatizada ejecutada el 2026-12-06 | Resultado |
|---|---|
| `npm run test:analitica` | Aprobado: 3/3 pruebas. |
| `npm run test:tracking` | Aprobado: 3/3 pruebas. |
| `npm run check` | Aprobado: cero errores y cero advertencias. |
| `npm run build` | Aprobado: build de producción generado correctamente. |

### Capturas aportadas y guardadas

Las evidencias de los flujos recibidos, aceptados y pagados se guardaron como
copias con el nombre del cliente y la referencia UUID de simulación cubiertos.
Las capturas de Analytics no muestran identificadores privados y se conservan
sin recorte. No se incluyen las capturas del Table Editor que exponen UUID de
cuentas o envíos.

- `docs/hito3/capturas/embudo-envio-recibido-anonimizada.png` — envío sintético recibido por Barbería El Patrón.
- `docs/hito3/capturas/pago-00-aceptacion-barberia-anonimizada.png` — aceptación y costo de prueba de USD 10.00.
- `docs/hito3/capturas/pago-01-confirmacion-cliente-anonimizada.png` — estado simulado `Pagado`, monto de USD 9.00 y cupón `BIENVENIDA10`; se ocultó la referencia.
- `docs/hito3/capturas/analitica-realtime.png` — eventos agregados en Google Analytics.
- `docs/hito3/capturas/analitica-decision-barberia.png` — evento agregado `submission_decision`.

Estas capturas corresponden a pruebas técnicas. No sustituyen una lectura
directa de la fila de conversión en Supabase, no acreditan una conversión real
de TikTok y no muestran `source=tiktok` en Google Analytics. Los enlaces y el
alcance de la evidencia de campaña están en
[`red_social/campana-tiktok.md`](./red_social/campana-tiktok.md).
