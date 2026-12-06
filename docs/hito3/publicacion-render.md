# Preparación de publicación en Render

## Estado actual de producción

Los sitios independientes se publican desde la rama `hito3-pago`:

- Aplicación: <https://corte-ideal.onrender.com>
- Microfrontend Lit: <https://corte-ideal-pago.onrender.com>
- JavaScript: <https://corte-ideal-pago.onrender.com/modulo-pago.js>

En la última verificación, las páginas, el JavaScript, la imagen Open Graph,
el manifest y `sw.js` respondieron HTTP 200 por HTTPS. El JavaScript devuelve
`Access-Control-Allow-Origin: https://corte-ideal.onrender.com`; un `fetch`
desde el origen principal y la importación real del elemento `<modulo-pago>`
funcionaron. Tras recargar la app para evitar el bundle anterior, se cargaron
los ocho estilos y tres barberías sin los errores anteriores de clave inválida.

En un contexto de navegador aislado se comprobó el marcador del cupón con
`?ref=tiktok`, la carga del módulo, el Service Worker activo y la apertura del
shell/catálogo almacenado al desconectar la red. Esto no prueba instalación
manual de PWA, sincronización de diseños autenticados ni escritura en Supabase.
La demo independiente de pago aceptó y rechazó tarjetas ficticias y limpió los
campos; no confirmó un pago real ni llamó a la RPC de Supabase.

La sesión descrita en la comprobación inicial no tenía Auth. La revalidación
posterior con una sesión cliente autorizada se realizó el 6 de diciembre de
2026; los flujos funcionales y los límites de esa prueba están documentados en
[`accesibilidad/INFORME-VALIDACION-2026-12-06.md`](./accesibilidad/INFORME-VALIDACION-2026-12-06.md).

## Despliegue

1. Los sitios ya están creados y publicados desde `render.yaml` en
   `hito3-pago`; no volver a crear servicios.
2. Mantén en Render, sin compartirlos en Git:
   - Aplicación: `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`.
   - Analítica opcional: `VITE_GA_MEASUREMENT_ID` con el ID de medición GA4.
     Déjalo sin configurar para mantener Google Analytics inactivo.
   - Privacidad: `VITE_PRIVACY_CONTACT_EMAIL` con una dirección supervisada por
     el equipo. La aplicación muestra que el contacto está pendiente si falta.
3. Los servicios ejecutan `npm ci && npm run build`; el sitio principal publica
   `dist` y el de pago usa `modulo-pago` como directorio raíz y publica su propio
   `dist`. El commit `d2d0d0d` actualizó el HTML público automáticamente.
4. El Static Site `corte-ideal-pago` ya devuelve `Access-Control-Allow-Origin:
   https://corte-ideal.onrender.com` para `/modulo-pago.js`; se comprobó también
   mediante `fetch` e importación del módulo desde la app.
5. El HTML público contiene `og:title`, `og:description`, `og:url` y `og:image`
   con el dominio de producción; la imagen responde HTTP 200.
6. Si cambia un dominio, actualiza `index.html`, `render.yaml`, el valor
   `VITE_MODULO_PAGO_URL` y el origen de la función en Supabase antes de volver
   a construir.

El módulo no necesita credenciales de Supabase ni claves de Gemini. No configures
`GEMINI_API_KEY`, tokens ni secretos del servidor como variables `VITE_*`.
El identificador GA4 no es una credencial; aun así, la aplicación solo inyecta
el script externo después del consentimiento explícito.

## Supabase Auth

En el Dashboard del proyecto, abre **Authentication → URL Configuration**:

- **Site URL** está configurada como `https://corte-ideal.onrender.com`.
- **Redirect URLs** incluye la URL de producción y las URL locales:
  `http://127.0.0.1:4173/`, `http://localhost:4173/`,
  `http://127.0.0.1:5173/`, `http://localhost:5173/` y
  `http://localhost:3000/`.
- En **Authentication → Providers → Email**, revisa y habilita la confirmación
  de correo. Verifica los enlaces de confirmación y recuperación.

En Auth se verificó que **Confirm email** sigue habilitado después de cambiar
`Site URL` y permitir las redirecciones anteriores. La interfaz distingue una
respuesta de registro con sesión activa de otra sin sesión, pero eso no verifica
por sí solo la entrega del correo. No se creó una cuenta de prueba de producción.

## Verificaciones funcionales realizadas

- La respuesta del bundle público contiene la clave pública de Supabase
  configurada localmente; la comparación se hizo en memoria y no se imprimió
  ningún valor. El bundle no contiene los nombres de `GEMINI_API_KEY`,
  `VITE_GEMINI_API_KEY` ni `SUPABASE_SERVICE_ROLE_KEY`.
- En el navegador principal cargaron ocho estilos y tres barberías. Se
  verificaron los seis títulos del aviso de privacidad y los controles de
  registro sin enviar un registro ni iniciar sesión.
- En un contexto desechable, `?ref=tiktok` mostró un elemento visible con
  `data-cupon="BIENVENIDA10"` y registró el origen normalizado `tiktok`.
- La demo pública independiente emitió `pago-completado` con el cupón y el
  descuento esperado de 10 %, y `pago-rechazado` para la tarjeta ficticia de
  rechazo. Los datos de tarjeta se borraron y no aparecieron en los eventos.
  Esta demo no equivale a confirmar un envío/pago en Supabase.
- El aviso de privacidad de analítica estaba sin consentimiento en el
  navegador de prueba; el script `gtag.js` no se cargó. La captura entregada
  por el responsable muestra un usuario activo y dos eventos
  `user_engagement`; no acredita los eventos personalizados del embudo.
- El contexto desechable abrió el shell de la app offline tras una visita
  online; una solicitud de red de prueba falló y la página/catálogo cacheado
  siguieron disponibles. No había sesión Auth, por lo que no se intentó
  sincronizar ningún diseño.

La confirmación obligatoria de correo y las URLs de Auth se verificaron en una
revisión previa del Dashboard. No se creó una cuenta nueva ni se probó la
entrega de correo durante la revalidación del 6 de diciembre. El consentimiento
de analítica permaneció sin otorgar. La rúbrica original y los anexos A/B no se
encuentran en el repositorio, por lo que no se afirma que los nombres de
eventos o el formato del guion coincidan literalmente con ellos.

## Open Graph y analítica

`index.html` define título, descripción e imagen PNG de 1200×630 bajo
`https://corte-ideal.onrender.com`. Se verificaron `og:title`,
`og:description`, `og:image`, la URL pública de la imagen y su respuesta HTTP
200. La evidencia proporcionada del informe GA4 se conserva en
[`red_social/ga4-tiempo-real.png`](./red_social/ga4-tiempo-real.png).

El bundle público contiene el ID GA4 configurado y la URL de carga de `gtag.js`.
En la prueba de producción el consentimiento no estaba otorgado y el script no
se cargó. Se instrumentan `referral_visit`,
`account_created`, `design_saved`, `design_finalized`, `submission_created`,
`submission_decision`, `simulated_payment_confirmed` y
`simulated_payment_rejected`; cada evento incluye `occurred_at` UTC ISO y una
ruta/ubicación sin query, fragmento ni referer. Se excluyen correos, nombres, texto libre e
identificadores de diseños. Las categorías de origen solo se envían a Google
Analytics si la persona aceptó analítica. La tabla de Supabase conserva los
campos mínimos de atribución del embudo para cuentas registradas con
independencia del consentimiento de GA4; esto se informa en el aviso de
privacidad. Los eventos son la instrumentación definida en este proyecto;
la rúbrica original no está en el repositorio para cotejar nombres o parámetros
exactos. No se deben presentar como verificados contra ese anexo hasta obtener
su versión fuente.

La atribución de origen también se conserva como metadatos de registro con una
lista cerrada (`tiktok`, `prueba`, `directo`, `otro` o `no_disponible`). El valor
`ref` no se guarda como texto arbitrario. La migración
`005_analitica_conversion_cupon.sql` crea una fila por cuenta Auth, permite al
usuario autenticado leer solo su fila y no concede escrituras directas a
`anon`/`authenticated`. La primera conversión solo se marca desde la transición
de un envío a `Pagado` cuando está `Aceptado`, la referencia existe, el cupón
es `BIENVENIDA10` y el monto coincide con el descuento calculado. Los datos
históricos sin una fecha verificable quedan con fecha nula; no se reconstruyen
fechas de llegada o pago a partir de conjeturas.

`?ref=prueba` es un alias de pruebas que conserva el comportamiento del cupón
real y presenta un elemento visible con `data-cupon="BIENVENIDA10"` incluso a
visitantes sin sesión. `?ref=tiktok` continúa siendo el enlace de campaña. En
ambos casos, GA4 sigue bloqueado hasta obtener consentimiento explícito.

La migración 005 se aplicó en Supabase y se consultaron sus resultados: RLS está
habilitado; la política de lectura propia existe; `authenticated` puede leer
pero no escribir directamente; `anon` no tiene lectura; los triggers de
registro y pago están habilitados; y las cuentas ya existentes tienen una fila
de embudo. La consulta devolvió solo verificaciones booleanas, sin leer ni
publicar datos personales. Las filas históricas conservan origen
`no_disponible` y fecha de llegada nula cuando no existe evidencia verificable.

## Verificación posterior al despliegue

- Abrir <https://corte-ideal.onrender.com/> y
  <https://corte-ideal.onrender.com/og-corte-ideal.png>.
- Comprobar <https://corte-ideal-pago.onrender.com/modulo-pago.js> y la cabecera
  CORS desde el origen HTTPS principal.
- Revisar Open Graph con `og:title`, `og:description` y `og:image`.
- Abrir `/?ref=prueba` en una ventana sin sesión y verificar el marcador visible
  `data-cupon="BIENVENIDA10"`; repetir `/?ref=tiktok` para el origen de campaña.
- Con una cuenta autorizada, confirmar el enlace de correo y probar registro.
  En la revalidación del 6 de diciembre se comprobó Gemini de texto, guardado
  explícito, envío de un diseño sintético y sincronización offline autenticada;
  el pago del nuevo envío requiere una respuesta real de la barbería.
- Con DevTools, comprobar que no se solicita `gtag/js` antes del consentimiento
  y, solo tras consentimiento otorgado por una persona, validar los eventos
  personalizados contra la rúbrica fuente. No se generaron eventos reales de
  embudo en la sesión de verificación.

La auditoría responsive publicada después de los commits `c2dc474` y
`880587a`, incluidos los resultados axe y las verificaciones funcionales con
sesión autorizada, se conserva en
[`accesibilidad/INFORME-VALIDACION-2026-12-06.md`](./accesibilidad/INFORME-VALIDACION-2026-12-06.md).
