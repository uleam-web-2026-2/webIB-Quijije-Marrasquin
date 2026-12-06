# Microfrontend de pago simulado

Aplicación independiente de Corte Ideal. Usa Lit y TypeScript; no importa Svelte ni código fuente de la aplicación principal. La compilación genera `dist/modulo-pago.js` como módulo ES.

## Desarrollo y comprobaciones

Desde esta carpeta:

```powershell
npm ci
npm run check
npm run build
npm test
npm run dev
```

La demostración independiente abre en `http://127.0.0.1:4174/`. Usa un pedido ficticio `DEMO-PEDIDO-001`, claramente identificado. En la aplicación principal configura `VITE_MODULO_PAGO_URL` con la URL del JavaScript del módulo.

Tarjetas exclusivamente ficticias:

- `4242 4242 4242 4242`: aprobación de la simulación.
- `4000 0000 0000 0002`: rechazo de la simulación.
- Cualquier otro número se rechaza; no introduzcas tarjetas reales.

El número, vencimiento y código se usan solo durante la simulación en memoria, se limpian antes de cualquier espera de conexión y nunca se incluyen en eventos, logs, IndexedDB, localStorage ni Supabase. Los eventos del navegador no son evidencia de cobro.

## Contrato público

Elemento: `<modulo-pago monto="25" pedido="ID-ENVIO" cupon="BIENVENIDA10">`.
El atributo booleano opcional `elegible` permite rechazar pedidos no elegibles.

`pago-completado` emite `{ pedido, monto, moneda, cupon, referencia }`; `monto` es el total después del descuento, `moneda` es `USD`, `cupon` es el código aplicado o `null`, y `referencia` es un UUID único de simulación compatible con la confirmación idempotente. `pago-rechazado` emite `{ pedido, motivo }`. Ambos son `CustomEvent` con `bubbles: true` y `composed: true`. Ningún evento contiene datos de tarjeta.

El cupón `BIENVENIDA10` descuenta 10 % con redondeo a centavos. Un cupón inválido no aplica descuento. Lit valida el formulario y simula 1500 ms de procesamiento. El servidor de Corte Ideal vuelve a comprobar elegibilidad, precio y cupón antes de actualizar el estado.

## Publicación en Render

Los sitios estáticos independientes están publicados con HTTPS:

- Aplicación principal: <https://corte-ideal.onrender.com>
- Módulo de pago: <https://corte-ideal-pago.onrender.com>
- JavaScript del módulo: <https://corte-ideal-pago.onrender.com/modulo-pago.js>

`render.yaml` fija `VITE_MODULO_PAGO_URL` al recurso JavaScript anterior y
permite CORS únicamente desde `https://corte-ideal.onrender.com`. La respuesta
publicada incluye `Access-Control-Allow-Origin` con ese origen; se verificaron
un `fetch` y la importación real del módulo desde la app. Cada cambio de dominio
requiere actualizar el Blueprint y volver a compilar la app principal.

La demo pública independiente se probó con las tarjetas exclusivamente
ficticias de esta guía: emitió los eventos de aprobación/rechazo, aplicó el
descuento BIENVENIDA10 y limpió los campos. La demo no llama a la RPC ni
confirma pagos en Supabase. El módulo necesita conexión y queda fuera de las
cachés offline; una aprobación visual no es un cobro real.
