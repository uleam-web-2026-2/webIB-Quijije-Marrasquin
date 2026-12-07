# Auditoría de accesibilidad y validación de producción

## Alcance

Aplicación publicada en <https://corte-ideal.onrender.com/>. Se auditó la
versión desplegada antes de las correcciones y se prepararon cambios pequeños
en CSS y semántica HTML. El flujo autenticado se probó solo con diseños
sintéticos; no se incluyeron nombres de cuenta, correos ni identificadores
privados en este informe.

## Estado antes de las correcciones

En Chromium, con `axe-core 4.10.3`, la página autenticada dio 47 reglas
aprobadas y dos violaciones en desktop, 390 px y zoom 200 %. En las tres
medidas se detectaron dos comprobaciones incompletas: `aria-prohibited-attr` y
`color-contrast`.

| Vista | Ancho CSS | `clientWidth` | `scrollWidth` | Desbordamiento |
|---|---:|---:|---:|---|
| Desktop | 1280 | 1261 | 1261 | No |
| Móvil | 390 | 371 | 371 | No |
| Zoom 200 % sobre 1280 px | 640 | 621 | 707 | Sí, 86 px |

El margen de 19 px entre `innerWidth` y `clientWidth` corresponde al scrollbar
del navegador; el desbordamiento se determina comparando `scrollWidth` con
`clientWidth`.

Hallazgos confirmados por axe:

1. El rótulo de la sección de diseños remotos usaba `#a77a2e` sobre blanco,
   con contraste 3.84:1, inferior al mínimo 4.5:1 para texto normal.
2. Los títulos de los envíos remotos se marcaban como `<h4>` dentro de una
   sección cuyo título es `<h2>`, saltando un nivel de encabezado.

El resultado íntegro de axe, reducido a selectores estables y sin datos del
usuario, está en [axe-resultados-antes-2026-12-06.json](./axe-resultados-antes-2026-12-06.json).

## Correcciones

- Se añadió `min-width: 0` a los elementos de la cuadrícula que podían imponer
  un ancho intrínseco mayor que el viewport.
- El aviso de privacidad cambia a una columna hasta 700 px.
- El rótulo de diseños remotos usa `#9f6c2e`, cuya relación calculada sobre
  blanco es 4.51:1.
- Los títulos de envíos remotos ahora son encabezados `<h3>`; se conserva un
  tamaño visual de 1 rem.
- Se agregó `axe-core` como dependencia de desarrollo para hacer repetible la
  auditoría.

## Validación de código

- `npm run check`: aprobado, 0 errores y 0 advertencias.
- `npm run build`: aprobado.
- `npm run test:offline`: 4 pruebas aprobadas.
- `npm run test:asistente`: 13 pruebas aprobadas.
- `npm run check:asistente`: aprobado.
- `npm run test:analitica`: 3 pruebas aprobadas.
- `npm run test:tracking`: 3 pruebas aprobadas.

## Estado después del despliegue

Se verificó en la versión publicada desde el commit `a78c94e`. La matriz de
axe no encontró violaciones en desktop, móvil ni zoom 200 %. La comprobación
ARIA incompleta desapareció después de añadir `role="group"` al resumen del
pago. axe aún marca dos controles de texto como contraste incompleto porque
no puede inferir su fondo; la revisión manual obtuvo texto negro sobre blanco,
21:1 en ambos.

El anillo de foco se ajustó a `#aa7c2f`: su contraste frente al fondo verde del
encabezado es 3.08:1 (antes 2.99:1). Las otras combinaciones revisadas también
superan sus umbrales: el rótulo dorado 4.51:1, texto oscuro en botón dorado
4.60:1, texto blanco en verde 11.47:1 y texto gris en blanco 5.55:1.

| Vista | Ancho CSS | `clientWidth` | `scrollWidth` | axe aprobadas | Violaciones |
|---|---:|---:|---:|---:|---:|
| Desktop | 1280 | 1261 | 1261 | 46 | 0 |
| Móvil | 390 | 371 | 371 | 47 | 0 |
| Zoom 200 % sobre 1280 px | 640 | 621 | 621 | 48 | 0 |

El informe estructurado completo y la revisión manual están en
[axe-resultados-despues-2026-12-06.json](./axe-resultados-despues-2026-12-06.json).
Las capturas de viewport son producción y no incluyen el perfil ni el correo
de la cuenta:

- [Desktop](./produccion-despues-desktop.png)
- [390 px](./produccion-despues-390px.png)
- [Zoom 200 %](./produccion-despues-zoom-200.png)
- [Foco visible mediante teclado](./produccion-despues-foco-teclado.png)

La captura [accesibilidad-vista-390px.png](./accesibilidad-vista-390px.png),
aportada el 6 de diciembre de 2026, muestra la aplicación publicada en un
viewport de 390 × 844 y zoom del navegador al 100 %. Se conserva como evidencia
visual de esa vista; no sustituye una ejecución de axe ni demuestra por sí sola
la accesibilidad de todos los controles fuera del área visible.

También se recibieron
[accesibilidad-vista-390px-zoom-200.png](./accesibilidad-vista-390px-zoom-200.png),
con viewport 390 × 1280 al 200 %, y
[acceso-datos-moviles.png](./acceso-datos-moviles.png). Son capturas visuales
proporcionadas por el responsable; no representan una nueva prueba de lector
de pantalla ni una auditoría automatizada.

Las imágenes `preview-despues-*.png` documentan el preview local y no se
presentan como evidencia de producción.

La navegación mediante teclado se verificó con 32 tabulaciones: 0 elementos
invisibles, sin foco o fuera del viewport. Los 73 controles interactivos
visibles tenían nombre accesible. El Service Worker estaba activo y controlaba
la página; el manifest estaba presente. No se observaron errores de consola en
la carga de producción. El consentimiento GA4 permaneció desactivado y el
script externo no se cargó.

## Verificaciones funcionales observadas en producción

- Con una sesión cliente autorizada, se generó una propuesta Gemini de texto,
  se aplicó, editó y guardó explícitamente. No se guardó automáticamente al
  generarla ni al aplicarla.
- En producción se generaron propuestas desde una imagen PNG ilustrada y un
  audio WAV sintetizado. Ambas quedaron en la pantalla de revisión; el conteo
  de filas remotas permaneció en 13 y no se aplicaron ni guardaron. La propuesta
  de audio se descartó explícitamente.
- El diseño sintético `QA Validación Prod 2026-12-06 11-58` quedó finalizado y
  sincronizado. Se envió a una barbería pública elegida; el estado confirmado
  fue `Recibido` / `Pendiente de respuesta`.
- Con `?ref=tiktok`, la página mostró `data-cupon="BIENVENIDA10"`.
- Se guardó `QA Offline Prod 2026-12-06 12-10` en la cola mientras el navegador
  estaba desconectado. La interfaz indicó que aún no estaba confirmado por
  Supabase. Al restablecer la conexión, Supabase confirmó una operación y la
  fila apareció como sincronizada; la cola quedó vacía.
- No se aceptó analítica en nombre del usuario; por tanto, no se atribuyen
  eventos GA4 a esta comprobación.
- El pago integrado mostró el cupón y el importe de prueba descontado en un
  envío aceptado existente. Se ejecutó la tarjeta ficticia de rechazo en el
  registro de prueba pendiente: el módulo rechazó la simulación, limpió los
  campos y confirmó que el estado del envío no cambió. No se completó un pago
  aprobado; la nueva solicitud sintética no puede habilitar pago hasta que la
  barbería responda.
- El conflicto/resolución de `QA Conflict 2026-12-06` consta en la evidencia
  funcional anterior de [sincronizacion-offline.md](../sincronizacion-offline.md);
  no se alteró ese diseño en esta revisión.

## Comprobaciones manuales pendientes

- Probar con un lector de pantalla real; la inspección del árbol accesible no
  sustituye esa prueba.
- Completar el pago integrado del nuevo envío solo después de una aceptación
  auténtica por parte de la barbería.
- Verificar la instalación desde el prompt/interfaz del navegador; solo se
  comprobaron HTTPS, manifest y control activo del Service Worker.
- Verificar eventos GA4 personalizados únicamente después de que una persona
  otorgue consentimiento explícito.
