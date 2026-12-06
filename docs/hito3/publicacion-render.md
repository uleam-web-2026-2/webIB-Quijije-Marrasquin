# Preparación de publicación en Render

## Estado

`render.yaml` prepara dos servicios estáticos independientes en la rama
`hito3-pago`: la aplicación principal (`corte-ideal-web`) y el microfrontend Lit
(`corte-ideal-pago`). Ambos se construyen desde sus respectivos directorios y
Render entrega sus dominios predeterminados con HTTPS. No se ha desplegado el
Blueprint: las dos URL previstas respondieron HTTP 404 y el Dashboard de Render
mostró su pantalla de inicio de sesión. No se ha configurado CORS de producción.

El dominio previsto de la aplicación es
`https://corte-ideal-web.onrender.com`; el del módulo es
`https://corte-ideal-pago.onrender.com`. Al usar un dominio personalizado o si
Render asigna otro hostname, actualiza `og:url`, `og:image`, la URL
`VITE_MODULO_PAGO_URL` y el origen CORS del módulo antes de volver a construir.

## Despliegue

1. Inicia sesión en Render, crea un Blueprint y conecta
   `uleam-web-2026-2/webIB-Quijije-Marrasquin`, seleccionando la rama
   `hito3-pago` y `render.yaml`. El Dashboard requiere una sesión de Render que
   no está disponible en este entorno.
2. Configura cuando Render lo solicite, sin compartirlos en Git:
   - Aplicación: `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`.
   - Analítica opcional: `VITE_GA_MEASUREMENT_ID` con el ID de medición GA4.
     Déjalo sin configurar para mantener Google Analytics inactivo.
   - Privacidad: `VITE_PRIVACY_CONTACT_EMAIL` con una dirección supervisada por
     el equipo. La aplicación muestra que el contacto está pendiente si falta.
3. Despliega primero `corte-ideal-pago`; espera a que su archivo
   `/modulo-pago.js` responda `200` por HTTPS. Solo después despliega
   `corte-ideal-web` para que su build integre la URL independiente del módulo.
   Si el sync del Blueprint programa ambos builds simultáneamente, pausa el
   build de la aplicación hasta que el módulo esté publicado. El servicio principal
   ejecuta `npm ci && npm run build` y publica `dist`; el servicio de pago usa
   `modulo-pago` como directorio raíz, ejecuta el mismo comando y publica su
   propio `dist`.
4. Comprueba en Render que ambos servicios terminen correctamente y visita sus
   URLs HTTPS. En el módulo, verifica que `modulo-pago.js` devuelve
   `Access-Control-Allow-Origin: https://corte-ideal-web.onrender.com`.
5. Si se usan dominios personalizados, limita CORS al origen HTTPS real de la
   aplicación, actualiza el build y vuelve a comprobar la respuesta del módulo.

El módulo no necesita credenciales de Supabase ni claves de Gemini. No configures
`GEMINI_API_KEY`, tokens ni secretos del servidor como variables `VITE_*`.
El identificador GA4 no es una credencial; aun así, la aplicación solo inyecta
el script externo después del consentimiento explícito.

## Supabase Auth

En el Dashboard del proyecto, abre **Authentication → URL Configuration**:

- Define **Site URL** como `https://corte-ideal-web.onrender.com`.
- Añade la URL HTTPS de producción a **Redirect URLs**. Para pruebas locales,
  conserva `http://127.0.0.1:4173/` cuando corresponda.
- En **Authentication → Providers → Email**, revisa y habilita la confirmación
  de correo. Verifica los enlaces de confirmación y recuperación.

En Auth se verificó que **Confirm email** está habilitado. El `Site URL` remoto
todavía es `http://localhost:3000` y la lista de Redirect URLs está vacía. No
se modificó porque la URL pública final no está desplegada ni comprobada. La
interfaz distingue una respuesta de registro con sesión activa de otra sin
sesión, pero eso no verifica por sí solo la entrega del correo.

## Open Graph y analítica

`index.html` define título, descripción y una imagen PNG de 1200×630 en el
dominio predeterminado previsto. Una vez desplegado, valida la imagen desde una
red externa y usa un depurador de enlaces para comprobar la vista previa de
WhatsApp/redes. Si el dominio cambia, actualiza esos metadatos.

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

- Abrir `https://corte-ideal-web.onrender.com/` y
  `https://corte-ideal-web.onrender.com/og-corte-ideal.png`.
- Comprobar `https://corte-ideal-pago.onrender.com/modulo-pago.js` y la cabecera
  CORS desde el origen HTTPS principal.
- Revisar Open Graph con `og:title`, `og:description` y `og:image`.
- Abrir `/?ref=prueba` en una ventana sin sesión y verificar el marcador visible
  `data-cupon="BIENVENIDA10"`; repetir `/?ref=tiktok` para el origen de campaña.
- Crear una cuenta controlada y confirmar el enlace de correo en un flujo real,
  sin registrar la dirección en evidencias.
- Con DevTools, comprobar que no se solicita `gtag/js` antes del consentimiento
  y que no se envían eventos si falta el ID de medición.
