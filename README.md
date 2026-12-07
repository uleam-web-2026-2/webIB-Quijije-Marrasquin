# Corte Ideal — Diseña tu propio estilo

Aplicación web para personalizar diseños de corte y compartirlos con barberías. Los flujos locales heredados y las operaciones remotas se mantienen separados.

## 👥 Integrantes
* **Estudiante 1:** Quijije Quijije Deivis Michael
* **Estudiante 2:** Marrasquin Anthony

## 🛠️ Requisitos Previos
* Node.js LTS instalado (v22.6+ recomendado para las pruebas del asistente).
* Git configurado.
* VS Code recomendado.

## Instrucciones de desarrollo

Instala por separado las dependencias de la aplicación y del microfrontend:

```powershell
npm ci
npm --prefix modulo-pago ci
```

Configura en `.env.local` las variables `VITE_SUPABASE_URL`,
`VITE_SUPABASE_PUBLISHABLE_KEY` y `VITE_MODULO_PAGO_URL`. No publiques sus
valores. Para el preview local del módulo, `VITE_MODULO_PAGO_URL` debe apuntar a
`http://127.0.0.1:4174/modulo-pago.js`.

Comandos de validación:

```powershell
npm run check
npm run build
npm run test:asistente
npm run check:asistente
npm run test:analitica
npm run test:tracking
npm run test:offline
npm run test:auth
npm run test:navigation
npm --prefix modulo-pago run check
npm --prefix modulo-pago run build
npm --prefix modulo-pago test
```

El menú principal usa rutas hash independientes; los controles de navegación del
navegador permiten volver y avanzar entre secciones. El estado del formulario se
conserva al cambiar de sección y los flujos locales heredados se identifican
como demostraciones exclusivas de este dispositivo.

Para desarrollo interactivo, ejecuta `npm run dev`. Para probar los builds
locales en los puertos de preview, inicia estos comandos en terminales
separadas:

```powershell
npm run preview -- --host 127.0.0.1 --port 4173 --strictPort
npm --prefix modulo-pago run preview
```

El módulo permite CORS para el preview de la aplicación en `127.0.0.1:4173`.

## 📄 Documentación del Hito 3
- Contrato, vistas, matriz de roles y requisitos: [`docs/hito3_hoja.md`](docs/hito3_hoja.md).
- Estado, contrato y pruebas: [`docs/hito3/pago-simulado.md`](docs/hito3/pago-simulado.md) y [`docs/hito3/sincronizacion-offline.md`](docs/hito3/sincronizacion-offline.md).
- Arquitectura, configuración y comprobaciones del asistente: [`docs/hito3/asistente-ia.md`](docs/hito3/asistente-ia.md).
- Registro, Auth y aprobación administrativa de barberías: [`docs/hito3/autenticacion-solicitudes-barberia.md`](docs/hito3/autenticacion-solicitudes-barberia.md).
- Privacidad, analítica, Render y verificación de Auth: [`docs/hito3/publicacion-render.md`](docs/hito3/publicacion-render.md).
- Protocolo y revisión provisional de resultados SUS: [`docs/hito3/pruebas/guion-preliminar.md`](docs/hito3/pruebas/guion-preliminar.md) y [`docs/hito3/pruebas/resultados-sus-2026-12-06.md`](docs/hito3/pruebas/resultados-sus-2026-12-06.md).
- Publicación, enlaces y límites de atribución de TikTok: [`docs/hito3/red_social/campana-tiktok.md`](docs/hito3/red_social/campana-tiktok.md).

## ☁️ Integración con Supabase
* **Variables locales:** `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` viven en `.env.local`; nunca publiques sus valores.
* **Migraciones:** 001–004 se reportaron aplicadas manualmente; no volver a ejecutarlas. La migración 005 se aplicó en Supabase y se verificaron RLS, permisos, políticas, triggers y filas para las cuentas existentes. La migración 006 se aplicó mediante CLI autenticado para solicitudes de barbería con RLS propio. Las fechas/orígenes históricos no disponibles quedan desconocidos; no se infieren.
* **Pago:** el módulo Lit es una simulación académica, no procesa dinero. El responsable reportó el flujo de envío, aceptación y pago con BIENVENIDA10 en Supabase: costo simulado USD 10.00 y USD 9.00 confirmados. También reportó idempotencia verificada en SQL con `ROLLBACK` y rechazo correcto sin modificar el pago del envío. No se repitió la solicitud idempotente por HTTP.
* **Publicación:** Render sirve la aplicación en <https://corte-ideal.onrender.com> y el microfrontend en <https://corte-ideal-pago.onrender.com>. En la verificación actual, ambos sitios y `/modulo-pago.js` respondieron HTTP 200 por HTTPS; el módulo devolvió CORS para el origen principal y se importó desde la app. La clave pública compilada coincide con la configuración local (sin revelar su valor), y cargaron los ocho estilos y tres barberías. Se verificaron Open Graph, la imagen, el cupón `?ref=tiktok`, la demo de pago ficticia y la apertura offline del shell en un navegador aislado. Registro, guardado/pago integrado y sincronización de diseños requieren una sesión autorizada y quedan sin revalidar en esta ronda. Gemini autenticado se probó con texto, fotografía y audio; los resultados y límites de evidencia están en [`docs/hito3/asistente-ia.md`](docs/hito3/asistente-ia.md). Ver también [`docs/hito3/publicacion-render.md`](docs/hito3/publicacion-render.md).
* **Privacidad y analítica:** el aviso de seis apartados, el permiso de contacto opcional y GA4 opcional están integrados. GA4 no carga su script ni envía datos hasta que se configure un ID de medición y se acepte el consentimiento. `?ref=tiktok` conserva el cupón real y `?ref=prueba` ofrece el mismo cupón y el marcador visible requerido para pruebas automáticas.

## 🔎 Estado de validación
El contrato del microfrontend cuenta con pruebas automatizadas independientes. El rechazo se probó con datos ficticios; la idempotencia del pago se comprobó en SQL dentro de una transacción con `ROLLBACK`, no por HTTP. La migración local de un diseño sintético desde `localStorage` a IndexedDB y su lectura tras recargar sin conexión se comprobaron en un preview aislado. El 6 de diciembre de 2026, en sesión cliente, se guardaron y sincronizaron diseños sintéticos sin conexión; también se detectó un conflicto real de versión tras HTTP 504, se conservó la copia local y se resolvió mediante reaplicación explícita, confirmada luego por HTTP 200. La discrepancia SQLSTATE `40001` está en los registros, pero no se pudo confirmar si un bloqueo de PostgreSQL causó la demora de 125 segundos. La resolución reveló y corrigió un `DataCloneError` al persistir datos reactivos de Svelte en IndexedDB. En la repetición autenticada de Gemini, texto CR7 respondió HTTP 200; foto y audio tuvieron fallos transitorios (gateway HTTP 546/502, con Gemini HTTP 503 en los eventos sanitizados) y luego solicitudes independientes exitosas HTTP 200. Las propuestas no se aplicaron ni guardaron. Las pruebas automatizadas cubren reintentos simulados, pero no se demostró recuperación del mismo intento fallido en producción. No se pudieron persistir capturas legibles de esta repetición; se conservaron las capturas previas válidas de fotografía y audio, sin presentarlas como evidencia de esta repetición. La propuesta textual previa fue aplicada, editada y guardada explícitamente. Los nombres de `GEMINI_API_KEY` y `ASISTENTE_ALLOWED_ORIGINS` están configurados como secretos de Supabase, sin leer ni publicar sus valores. Consulta [`docs/hito3/asistente-ia.md`](docs/hito3/asistente-ia.md) y [`docs/hito3/sincronizacion-offline.md`](docs/hito3/sincronizacion-offline.md); nunca añadas la clave al frontend o a `.env.local`.
