# Módulo de pago simulado — Hito 3

## Alcance e implementación

`modulo-pago/` es un proyecto TypeScript/Lit independiente. `npm run build` en esa carpeta produce una demo ficticia en `dist/index.html` y el módulo ES `dist/modulo-pago.js`. La aplicación principal (`src/moduloPago.ts`) carga el módulo bajo demanda con `<script type="module">`, solo para un envío cliente `Aceptado`, con costo mayor que cero y pago `Pendiente`.

El módulo acepta los atributos `monto`, `pedido`, `cupon` y el indicador opcional `elegible`. `BIENVENIDA10` descuenta 10 % con redondeo a centavos; un código no reconocido no descuenta. La tarjeta ficticia `4242 4242 4242 4242` simula aprobación, `4000 0000 0000 0002` simula rechazo y cualquier otro número se rechaza. No se conectan pasarelas ni se procesan cobros.

El formulario valida longitud del número, vencimiento y código. Los campos se limpian antes de cualquier espera de conexión o procesamiento; los datos de tarjetas ficticias nunca se envían a Supabase ni se incluyen en eventos. `pago-completado` emite `{ pedido, monto, moneda: 'USD', cupon, referencia }`; la referencia UUID es única para la simulación y necesaria para la solicitud idempotente. El contrato de ambos eventos está descrito en `docs/hito3_hoja.md` §5.

En la aplicación principal, el formulario solo se presenta con estado de conexión disponible y el módulo solicita una validación de sesión a Supabase antes de simular; la RPC vuelve a validar la sesión al confirmar. `navigator.onLine` es una señal adicional, no la prueba final de conectividad. Si falla el chequeo Auth o la RPC, no se marca el envío como `Pagado` y se conserva la referencia para poder reintentar idempotentemente.

La aplicación principal extrae `ref=tiktok` de la URL para conservar `BIENVENIDA10` en `localStorage` del navegador y volver a aplicarlo al pago elegible. No se integra una plataforma de analítica ni se infiere que una visita o pago haya ocurrido.

## Autoridad del servidor y datos

`src/lib/negocioSupabase.ts` llama `hito3_confirmar_pago_simulado(p_id_envio, p_referencia_pago, p_cupon)`. No transmite el monto declarado por el navegador. La migración `docs/hito3/migraciones/003_pago_simulado.sql` comprueba la identidad, el rol cliente, propiedad del diseño, aceptación, costo positivo, cupón e idempotencia; calcula el monto desde el costo del envío y solo entonces marca `Pagado`.

La RPC no mueve dinero. El módulo estático que emite un evento de aprobación no demuestra un cobro real y no se debe usar para cobrar servicios. Una repetición con la misma referencia y los mismos datos devuelve el envío ya confirmado; referencias diferentes no pueden volver a marcar el envío como pagado. No se habilita el flujo offline.

Según confirmación del responsable, las migraciones 001, 002 y 003 se ejecutaron manualmente en Supabase y devolvieron `Success. No rows returned`. La prueba del envío remoto identificó SQLSTATE 42702 (`usuario_id` ambiguo) en las RPC de envío y respuesta de 001. La migración correctiva `docs/hito3/migraciones/004_corregir_ambiguedad_usuario_id.sql` reemplaza únicamente esas funciones, conserva sus permisos y validaciones y está pendiente de aplicación manual. No volver a ejecutar 001, 002 ni 003.

## Publicación independiente en Render

No se ha configurado Render ni existe todavía una URL pública del módulo. Para publicarlo sin inventar un dominio:

1. Crear un Static Site independiente desde el repositorio.
2. **Root Directory:** `modulo-pago`.
3. **Build Command:** `npm ci && npm run build`.
4. **Publish Directory:** `dist`.
5. Configurar en Render una cabecera `Access-Control-Allow-Origin` con el origen HTTPS exacto de la aplicación principal. No usar `*`; el origen definitivo se configura cuando se conozca el dominio real.
6. La URL del recurso deberá terminar en `/modulo-pago.js`.
7. En el entorno de build de la aplicación principal, configurar `VITE_MODULO_PAGO_URL` con la URL HTTPS real del recurso y volver a compilar.

En local, la demo independiente usa `http://127.0.0.1:4174/`. Para probar la integración con la aplicación compilada, configurar `VITE_MODULO_PAGO_URL=http://127.0.0.1:4174/modulo-pago.js`; el servidor Vite del módulo permite CORS a los orígenes locales de desarrollo/preview. `.env.local` está ignorado por Git y contiene esa URL solo para las pruebas locales de esta copia; sus valores de Supabase no deben compartirse. El Service Worker de la aplicación no guarda el módulo en Cache Storage.

## Verificación y límites

| Comprobación | Estado |
|---|---|
| `npm run check` de la aplicación principal | Aprobado durante la integración: cero errores y cero advertencias. |
| `npm run build` de la aplicación principal | Aprobado en esta integración; Vite generó el build de producción. |
| `npm --prefix modulo-pago run check` y `run build` | Aprobados para la reconciliación; el build genera `dist/index.html` y `dist/modulo-pago.js`. |
| `npm --prefix modulo-pago test` | Aprobado: verifica aprobación/rechazo, elegibilidad, conexión, moneda, contrato de eventos, dos referencias UUID distintas, cupón válido e inválido, total y limpieza antes del procesamiento. Los datos sensibles no aparecen en los eventos ni en `localStorage`. |
| Previews locales `4173` y `4174` | Verificados por HTTP: ambas páginas y `modulo-pago.js` respondieron 200; el módulo permitió el origen `http://127.0.0.1:4173`. No se usaron cuentas Supabase ni se probó una confirmación remota. |
| Referido `?ref=tiktok` | Implementado: conserva `BIENVENIDA10` localmente para pagos elegibles. La prueba automatizada del contrato no simula la navegación de referido. |
| Persistencia en Supabase, autorización y repetición idempotente | Pendiente: aplicar 004 y completar las pruebas con cuentas autorizadas. |
| Visualización de `Pagado` en una cuenta barbería | Pendiente de pruebas con cuentas reales autorizadas. |
| CORS y URL pública de Render | Pendiente de publicación y configuración del origen HTTPS real. |
| Auditoría axe de la interfaz nueva | Pendiente de ejecutar la auditoría con navegador/auditoría configurada. |

La migración 003 se reportó aplicada por el responsable; 004 está preparada y aún no se ha ejecutado. Las pruebas aisladas no confirman ni representan un pago confirmado en Supabase. El envío remoto, la repetición idempotente y la visualización del pago en una cuenta barbería requieren aplicar 004 y usar cuentas autorizadas.
