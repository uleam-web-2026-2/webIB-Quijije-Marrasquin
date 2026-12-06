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

Los resultados de axe, dimensiones y capturas **posteriores al despliegue**
se añadirán tras comprobar la versión corregida en producción. Las imágenes
`preview-despues-*.png` documentan el preview local y no se presentan como
evidencia de producción.

## Verificaciones funcionales observadas en producción

- Con una sesión cliente autorizada, se generó una propuesta Gemini de texto,
  se aplicó, editó y guardó explícitamente. No se guardó automáticamente al
  generarla ni al aplicarla.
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
  envío aceptado existente, pero no se completó otra operación de pago ni se
  alteró su estado. La nueva solicitud sintética no puede habilitar pago hasta
  que la barbería responda.
- El conflicto/resolución de `QA Conflict 2026-12-06` consta en la evidencia
  funcional anterior de [sincronizacion-offline.md](../sincronizacion-offline.md);
  no se alteró ese diseño en esta revisión.

## Comprobaciones manuales pendientes

- Probar con un lector de pantalla real; la inspección del árbol accesible no
  sustituye esa prueba.
- Completar el pago integrado del nuevo envío solo después de una aceptación
  auténtica por parte de la barbería.
- Verificar eventos GA4 personalizados únicamente después de que una persona
  otorgue consentimiento explícito.
