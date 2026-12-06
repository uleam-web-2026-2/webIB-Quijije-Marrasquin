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

## Publicación en Render (pendiente)

Crear un Static Site independiente con:

- **Root Directory:** `modulo-pago`
- **Build Command:** `npm ci && npm run build`
- **Publish Directory:** `dist`
- **CORS:** permitir el origen HTTPS final de Corte Ideal en la respuesta del archivo JavaScript; no usar `*` en producción.
- **URL del archivo:** `https://<dominio-real-del-modulo>/modulo-pago.js`
- **Aplicación principal:** configurar `VITE_MODULO_PAGO_URL` con esa URL HTTPS antes de compilar/publicar Corte Ideal.

No existe todavía una URL pública y no se afirma que Render esté configurado. No se trata de una pasarela ni de un cobro real. El módulo necesita conexión y queda fuera de las cachés offline.
