# Preparación de publicación en Render

## Estado

Los dos sitios estáticos independientes se desplegaron manualmente en Render
desde la rama `hito3-pago`:

- Aplicación: <https://corte-ideal.onrender.com>
- Microfrontend Lit: <https://corte-ideal-pago.onrender.com>
- JavaScript: <https://corte-ideal-pago.onrender.com/modulo-pago.js>

Las dos páginas y el archivo JavaScript respondieron HTTP 200 por HTTPS; la
imagen social, el manifest y `sw.js` también respondieron HTTP 200. El commit
`d2d0d0d` se publicó en `hito3-pago` y el HTML del sitio principal se actualizó:
`og:url` y `og:image` ya usan `corte-ideal.onrender.com`. Sin embargo, la
respuesta del JavaScript de pago todavía no incluye
`Access-Control-Allow-Origin`; una prueba `fetch` desde la aplicación fue
bloqueada por CORS. El cambio del Blueprint no se reflejó en el servicio
existente; sincronizar el Blueprint o configurar la cabecera en el Static Site
de Render y volver a probar. El Service Worker quedó registrado y controlando
la página; no se completó el prompt/flujo de instalación de PWA.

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
4. En el Static Site `corte-ideal-pago`, configura la regla de headers para
   `/modulo-pago.js` con `Access-Control-Allow-Origin:
   https://corte-ideal.onrender.com` y `Access-Control-Allow-Methods: GET,
   HEAD, OPTIONS`, o sincroniza el Blueprint existente con esos valores. La
   regla declarada en `render.yaml` no se reflejó en el servicio desplegado.
5. Verifica después del cambio que el archivo JavaScript devuelve
   `Access-Control-Allow-Origin: https://corte-ideal.onrender.com` y que el HTML
   publicado apunta a la misma URL en `og:url` y `og:image`.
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

## Incidencia de configuración en producción

La página pública y el bundle cargan, pero las consultas de estilos y barberías
recibieron HTTP 401 `Invalid API key`. El `VITE_SUPABASE_URL` compilado coincide
con la URL configurada localmente, pero el `VITE_SUPABASE_PUBLISHABLE_KEY`
compilado no coincide con el valor local que sí respondió HTTP 200 en una
consulta de solo lectura. No se imprimió, registró ni copió el valor. El
Dashboard de Render muestra el formulario de inicio de sesión; la variable no
se puede corregir desde esta sesión. En Render, abre el servicio
`corte-ideal-web` → **Environment**, actualiza `VITE_SUPABASE_PUBLISHABLE_KEY`
con el valor ya válido de `.env.local` directamente en el campo y redeploya el
servicio. No lo compartas por chat, Git, capturas ni documentación.

En la interfaz pública se verificaron los formularios, el marcador visible de
`BIENVENIDA10` tanto con `?ref=prueba` como con `?ref=tiktok`, y los seis
apartados del aviso de privacidad. No se añadió una captura de producción al
repositorio: la captura visual del marcador no se pudo exportar como un archivo
válido desde el navegador integrado.

Hasta completar esa acción, la interfaz pública muestra el cupón y los
formularios, pero no puede cargar el catálogo remoto ni probar el inicio de
sesión/registro, diseños, barberías, Gemini autenticado, pagos ni sincronización
con Supabase. Los errores 401 observados corresponden a esta configuración; no
se afirma que la consola esté libre de errores. Manifest, Service Worker e
imagen social sí respondieron HTTP 200; no se completó una instalación PWA real.
La Edge Function `asistente` acepta el origen productivo: su preflight respondió
HTTP 204 con el `Access-Control-Allow-Origin` exacto; sin sesión, el gateway
rechazó la llamada con HTTP 401. El valor secreto `GEMINI_API_KEY` no se leyó.

## Open Graph y analítica

`index.html` define título, descripción y una imagen PNG de 1200×630 bajo
`https://corte-ideal.onrender.com`. En la revisión del sitio existente, la imagen
respondió HTTP 200, pero los metadatos del HTML publicado aún señalaban el
hostname anterior; este cambio los corrige. Después del despliegue, comprueba el
HTML y usa un depurador de enlaces para validar la vista previa de WhatsApp/redes.

La integración GA4 está desactivada hasta configurar `VITE_GA_MEASUREMENT_ID`
y obtener consentimiento opcional. Se instrumentan `referral_visit`,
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
- Crear una cuenta controlada y confirmar el enlace de correo en un flujo real,
  sin registrar la dirección en evidencias. La confirmación obligatoria está
  habilitada; esta prueba de usuario no se realizó durante la inspección. Antes,
  corrige la clave de Supabase en el entorno Render indicado arriba.
- Con DevTools, comprobar que no se solicita `gtag/js` antes del consentimiento
  y que no se envían eventos si falta el ID de medición.
