# Declaración del Hito 3 – Corte Ideal

## Operación sin conexión

En nuestra aplicación Corte Ideal decidimos que los usuarios puedan consultar los estilos de corte que se almacenaron anteriormente y los diseños guardados de manera local, incluso cuando no tengan conexión a Internet.

Elegimos esta operación porque permite que el cliente pueda revisar las características de su corte en cualquier momento sin depender completamente de una conexión. La aplicación guarda los recursos necesarios mediante el Service Worker y recupera los estilos almacenados cuando no hay Internet.

También se muestra un mensaje con la fecha y hora de la última actualización para que el usuario conozca cuándo se obtuvieron los datos. Las operaciones que necesitan guardar o enviar información a Supabase requieren conexión.

## Contrato del módulo de pago

Para el futuro módulo de pago proponemos los siguientes atributos:

| Atributo | Tipo | Descripción |
| --- | --- | --- |
| idDiseno | string | Identificador del diseño seleccionado. |
| idServicio | string | Identificador del servicio de barbería. |
| monto | number | Valor total del servicio. |
| moneda | string | Moneda utilizada, USD. |

Los eventos propuestos son:

- pago-iniciado: informa que comenzó el proceso de pago.
- pago-confirmado: informa que el pago se realizó correctamente.
- pago-rechazado: informa que el pago no pudo completarse.
- pago-cancelado: informa que el usuario canceló el proceso.

Este contrato define cómo se comunicará el futuro módulo de pago con nuestra aplicación, sin implementar todavía una pasarela de pago real.
