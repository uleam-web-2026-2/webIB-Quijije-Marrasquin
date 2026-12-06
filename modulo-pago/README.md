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

La publicación independiente en Render y la configuración CORS del origen HTTPS
final siguen pendientes. Configura `VITE_MODULO_PAGO_URL` en el build de la
aplicación principal con la URL HTTPS de `modulo-pago.js`; no uses una URL
ficticia ni habilites CORS abierto en producción.

Consulta [`LEEME.md`](./LEEME.md) y
[`../docs/hito3/pago-simulado.md`](../docs/hito3/pago-simulado.md) para el
detalle de integración, límites y estado de las pruebas.
