# Módulo de pago simulado — Hito 3

## Alcance e implementación

`modulo-pago/` es un proyecto TypeScript/Lit independiente. `npm run build` en esa carpeta produce una demo ficticia en `dist/index.html` y el módulo ES `dist/modulo-pago.js`. La aplicación principal (`src/moduloPago.ts`) carga el módulo bajo demanda con `<script type="module">`, solo para un envío cliente `Aceptado`, con costo mayor que cero y pago `Pendiente`.

El módulo acepta los atributos `monto`, `pedido` y `cupon`. `BIENVENIDA10` descuenta 10 % con redondeo a centavos; un código no reconocido no descuenta. La tarjeta ficticia `4242 4242 4242 4242` simula aprobación, `4000 0000 0000 0002` simula rechazo y cualquier otro número se rechaza. No se conectan pasarelas ni se procesan cobros.

El formulario valida longitud del número, vencimiento y código, pero no conserva esos datos después de la simulación; no los envía a Supabase ni los incluye en los eventos. Las referencias UUID generadas son identificadores de simulación, no referencias de cobros. El contrato de `pago-completado` y `pago-rechazado` está descrito en `docs/hito3_hoja.md` §5.

En la aplicación principal, el formulario solo se presenta con estado de conexión disponible y el módulo solicita una validación de sesión a Supabase antes de simular; la RPC vuelve a validar la sesión al confirmar. `navigator.onLine` es una señal adicional, no la prueba final de conectividad. Si falla el chequeo Auth o la RPC, no se marca el envío como `Pagado` y se conserva la referencia para poder reintentar idempotentemente.

La aplicación principal extrae `ref=tiktok` de la URL para conservar `BIENVENIDA10` en `localStorage` del navegador y volver a aplicarlo al pago elegible. No se integra una plataforma de analítica ni se infiere que una visita o pago haya ocurrido.

## Autoridad del servidor y datos

`src/lib/negocioSupabase.ts` llama `hito3_confirmar_pago_simulado(p_id_envio, p_referencia_pago, p_cupon)`. No transmite el monto declarado por el navegador. La migración `docs/hito3/migraciones/003_pago_simulado.sql` comprueba la identidad, el rol cliente, propiedad del diseño, aceptación, costo positivo, cupón e idempotencia; calcula el monto desde el costo del envío y solo entonces marca `Pagado`.

La RPC no mueve dinero. El módulo estático que emite un evento de aprobación no demuestra un cobro real y no se debe usar para cobrar servicios. Una repetición con la misma referencia y los mismos datos devuelve el envío ya confirmado; referencias diferentes no pueden volver a marcar el envío como pagado. No se habilita el flujo offline.

Según confirmación del responsable, las migraciones 001 y 002 ya se ejecutaron manualmente en Supabase y devolvieron `Success. No rows returned`. La migración 003 se preparó en el repositorio, pero no se ha ejecutado. La interfaz espera sus nuevas columnas en las consultas de envíos; ejecutar y revisar 003 antes de publicar la versión principal que incorpora esta integración. No se volvió a ejecutar 001 ni 002.

## Publicación independiente en Render

No se ha configurado Render ni existe todavía una URL pública del módulo. Para publicarlo sin inventar un dominio:

1. Crear un Static Site independiente desde el repositorio.
2. **Root Directory:** `modulo-pago`.
3. **Build Command:** `npm ci && npm run build`.
4. **Publish Directory:** `dist`.
5. Configurar en Render una cabecera `Access-Control-Allow-Origin` con el origen HTTPS exacto de la aplicación principal. No usar `*`; el origen definitivo se configura cuando se conozca el dominio real.
6. La URL del recurso deberá terminar en `/modulo-pago.js`.
7. En el entorno de build de la aplicación principal, configurar `VITE_MODULO_PAGO_URL` con la URL HTTPS real del recurso y volver a compilar.

En local, la demo independiente usa `http://127.0.0.1:4174/`. Para probar la integración con la aplicación compilada, configurar temporalmente `VITE_MODULO_PAGO_URL=http://127.0.0.1:4174/modulo-pago.js`; el servidor Vite del módulo permite CORS a los orígenes locales de desarrollo/preview. El Service Worker de la aplicación no guarda el módulo en Cache Storage.

## Verificación y límites

| Comprobación | Estado |
|---|---|
| `npm run check` de la aplicación principal | Aprobado en esta implementación: sin errores ni advertencias. |
| `npm run build` de la aplicación principal | Aprobado en esta implementación. |
| `npm run build` independiente en `modulo-pago/` | Aprobado: TypeScript y build Vite completados; se generaron `dist/index.html` y `dist/modulo-pago.js`. |
| Demo independiente en preview `4174` | Comprobada en navegador automatizado; la página y el archivo `modulo-pago.js` respondieron correctamente. |
| Tarjeta ficticia aprobada y contrato del evento | Comprobado: `4242 4242 4242 4242` produjo `pago-completado` con `pedido`, monto final, cupón y referencia UUID; no apareció ningún dato de tarjeta en el evento. |
| Tarjeta ficticia rechazada y contrato del evento | Comprobado: `4000 0000 0000 0002` produjo `pago-rechazado` con `pedido` y motivo `tarjeta_rechazada`; no apareció ningún dato de tarjeta en el evento. |
| Cupón válido e inválido | Comprobado: `BIENVENIDA10` descontó $2.50 de $25.00 y calculó $22.50; un código no válido aplicó $0.00 de descuento y mantuvo $25.00. |
| Carga ES module entre previews | Comprobado en navegador: el módulo en 4174 se cargó y registró desde una página en 4173 (CORS). Esto valida la carga entre orígenes, no la integración condicionada a un envío real. No se autenticó un cliente. |
| Cupón de referido | Comprobado en preview: `?ref=tiktok` guardó `BIENVENIDA10` en el almacenamiento local del navegador. La clave temporal usada por la comprobación fue retirada después de la prueba. |
| Persistencia en Supabase, autorización y repetición idempotente | Pendiente: ejecutar 003 y probar con una cuenta cliente autorizada. |
| Visualización de `Pagado` en una cuenta barbería | Pendiente de pruebas con cuentas reales autorizadas. |
| CORS y URL pública de Render | Pendiente de publicación y configuración del origen HTTPS real. |
| Auditoría axe de la interfaz nueva | Pendiente de ejecutar la auditoría con navegador/auditoría configurada. |

La migración 003 se parseó localmente con `pglast` (14 sentencias SQL, 3 bloques DO y el cuerpo PL/pgSQL de la RPC). Esto valida sintaxis parseable, pero no sustituye ejecutar la migración en PostgreSQL; no se ejecutó SQL remotamente ni contra una instancia local. No se crearon pedidos, usuarios ni participantes para estas pruebas.
