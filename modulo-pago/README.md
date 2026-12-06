# Microfrontend de pago simulado — Hito 3

Componente independiente construido con Lit y TypeScript. `npm run build`
genera la demo (`dist/index.html`) y el módulo ES (`dist/modulo-pago.js`).
La aplicación principal carga el módulo bajo demanda; el evento aprobado debe
incluir una referencia UUID para que Corte Ideal pueda solicitar la confirmación
idempotente a Supabase.

## Desarrollo y verificación

```powershell
npm ci
npm run dev
npm run check
npm run build
npm test
```

La demo local usa `http://127.0.0.1:4174/`. Las únicas tarjetas aceptadas para
la simulación son `4242 4242 4242 4242` (aprobada) y
`4000 0000 0000 0002` (rechazada); cualquier otra se rechaza. No introduzcas
datos de tarjetas reales.

## Contrato

Elemento: `<modulo-pago monto="25" pedido="ID-ENVIO" cupon="BIENVENIDA10">`.
El atributo opcional `elegible` permite rechazar pedidos no elegibles. La
aplicación principal crea el elemento únicamente para envíos aceptados, con
costo positivo y estado de pago pendiente.

`pago-completado` emite `{ pedido, monto, moneda, cupon, referencia }`:
`monto` es el total tras el descuento, `moneda` es `USD`, `cupon` es el código
aplicado o `null`, y `referencia` es un UUID único de simulación. La aplicación
principal consume la referencia para llamar
`hito3_confirmar_pago_simulado(p_id_envio, p_referencia_pago, p_cupon)`.
`pago-rechazado` emite `{ pedido, motivo }`. Ningún evento contiene número,
vencimiento o código de seguridad.

`BIENVENIDA10` descuenta 10 % con redondeo a centavos. Un cupón desconocido no
aplica descuento. Los datos introducidos solo se usan para la simulación en
memoria, se limpian antes de cualquier espera de conexión y nunca se guardan ni
se transmiten.

## Publicación

El módulo está publicado en Render en
<https://corte-ideal-pago.onrender.com>; el archivo ES independiente es
<https://corte-ideal-pago.onrender.com/modulo-pago.js>. La aplicación principal
está en <https://corte-ideal.onrender.com>. `render.yaml` configura
`VITE_MODULO_PAGO_URL` y limita CORS al origen HTTPS de esa aplicación; no uses
una URL ficticia ni habilites CORS abierto en producción. La respuesta
publicada aún no incluía la cabecera CORS durante la auditoría; volver a
verificarla después de sincronizar el Blueprint o actualizar los headers del
Static Site existente en Render.

Consulta [`LEEME.md`](./LEEME.md) y
[`../docs/hito3/pago-simulado.md`](../docs/hito3/pago-simulado.md) para el
detalle de integración, límites y estado de las pruebas.
