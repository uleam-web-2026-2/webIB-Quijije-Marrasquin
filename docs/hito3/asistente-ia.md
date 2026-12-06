# Asistente con IA — Hito 3

## Alcance y arquitectura

El asistente ofrece tres entradas en **Personalizar corte**: texto libre, una fotografía de referencia o un archivo de audio describiendo el corte. Gemini propone valores para los campos existentes: estilo base, degradado, longitud, textura, diseño lateral, nuca, barba y observaciones.

```text
Formulario Svelte
  └─ cliente autenticado Supabase JS
      └─ Edge Function `asistente` (JWT + perfil cliente)
          ├─ consulta de solo lectura a `estilos_base`
          └─ Gemini Interactions API (`gemini-4-hydrogen`, `store: false`)
```

- El navegador invoca la Edge Function usando la sesión de Supabase. La función vuelve a validar el token con Auth, exige un perfil cliente único mediante `hito3_obtener_mi_cliente()` y rechaza usuarios que también tengan perfil de barbería mediante `hito3_obtener_mi_barberia()`.
- La función consulta los nombres actuales de `estilos_base` con la clave pública; no emplea `service_role`.
- La entrada multimedia se envía inline a Gemini; no se usa Files API ni se guarda el archivo en Storage, tablas o una cola local.
- La función construye un esquema de respuesta con opciones enumeradas desde el catálogo real y listas cerradas equivalentes a `src/lib/diseños.ts`. Rechaza campos extra, valores inventados y respuestas mal formadas.
- La Edge Function no inserta ni actualiza diseños, no llama RPC de escritura y no sincroniza la propuesta.
- La aplicación presenta la propuesta para revisión. **Aplicar a los campos** solo la copia a controles editables; **Descartar** no modifica el formulario. La aceptación no activa el guardado automático del borrador asistido. Para persistir hay que usar los controles de guardado existentes.
- Con un error de red, de configuración o del proveedor se muestra un aviso y se conserva la edición manual.

## Límites y formatos

| Entrada | Límite | Formatos admitidos |
|---|---:|---|
| Texto | 2.000 caracteres | Texto |
| Contexto adicional para imagen/audio | 500 caracteres | Texto opcional |
| Fotografía | 5 MiB | JPEG, PNG, WebP |
| Audio | 8 MiB | MP3, WAV, OGG, FLAC, AAC |
| Cuerpo JSON recibido por la función | 12 MiB | JSON |

La función verifica MIME, firma de archivo y longitud decodificada. Estas comprobaciones no certifican que el archivo esté libre de contenido malicioso; limitarse a imágenes/audio propios o autorizados. No se aceptan formatos desconocidos. No enviar tarjetas, contraseñas, datos de salud, datos sensibles ni información de terceros sin autorización.

## Privacidad y tratamiento

Al generar una propuesta, el texto escrito o el archivo elegido se envía desde el navegador a Supabase y la función lo reenvía a Gemini junto con los nombres de estilos base disponibles. La aplicación no adjunta a Gemini el nombre del cliente, el identificador de cuenta/diseño, el nombre del archivo ni credenciales; cualquier dato que la persona incluya en el texto, la imagen o el audio sí se transmite. Los archivos se mantienen temporalmente en memoria y viajan inline; el código no los guarda en base de datos, Storage ni Files API. La solicitud usa `store: false`.

`store: false` solicita una interacción sin almacenamiento conversacional para reutilizar estado; **no garantiza por sí solo ausencia de procesamiento, registro transitorio o retención operacional por parte del proveedor**. Según los términos oficiales de Gemini API consultados para esta implementación, el nivel gratuito puede usar las entradas y respuestas para mejorar productos y permitir revisión humana; en el nivel de pago las entradas/respuestas no se usan para mejorar productos, pero pueden registrarse transitoriamente para seguridad y cumplimiento. Las condiciones aplicables pueden cambiar:

- [Términos adicionales de Gemini API](https://aistudio.google.com/docs/terms)
- [Modelo Gemini 4 Hydrogen](https://aistudio.google.com/docs/models/gemini-4-hydrogen)
- [Audio inline](https://aistudio.google.com/docs/audio#inline-audio)
- [Imagen inline](https://aistudio.google.com/docs/image-understanding#inline-image)
- [Salida estructurada](https://aistudio.google.com/docs/structured-output)
- [Supabase Edge Function CORS](https://supabase.com/docs/guides/functions/cors)
- [Límites de Edge Functions](https://supabase.com/docs/guides/functions/limits)

Antes de habilitar el asistente para otras personas, verificar en el proyecto Google el nivel de servicio/facturación y revisar términos y aviso de privacidad. La sección **Inteligencia artificial** de la aplicación informa de la transmisión y solicita confirmación antes de cada envío. Este aviso no sustituye una política de privacidad completa ni una evaluación legal.

## Configuración privada y despliegue

1. En Google AI Studio crea una clave para un proyecto autorizado y revisa el nivel de servicio, cuota y términos. **No compartas la clave en el chat, no la pongas en `.env.local`, `VITE_*`, el frontend ni el repositorio.**
2. En Supabase Dashboard abre **Project Settings → Edge Functions → Secrets** y añade:
   - `GEMINI_API_KEY`: la clave creada en Google.
   - `ASISTENTE_ALLOWED_ORIGINS`: orígenes exactos separados por coma. Para preview local: `http://127.0.0.1:4173`; para desarrollo Vite: `http://localhost:5173` o `http://127.0.0.1:5173`. Añade el origen HTTPS exacto de producción cuando exista. No uses `*`.
3. La plataforma proporciona `SUPABASE_URL` y una clave pública (`SUPABASE_ANON_KEY` o `SUPABASE_PUBLISHABLE_KEY`) a la función. No configurar ni usar `SUPABASE_SERVICE_ROLE_KEY` para este flujo.
4. Instala/usa Supabase CLI en una terminal local autenticada y enlaza el proyecto con el Project Ref de Dashboard:

   ```powershell
   supabase login
   supabase link --project-ref <PROJECT_REF>
   supabase functions deploy asistente
   ```

   `supabase/config.toml` mantiene `verify_jwt = true`. No desactives la verificación JWT.
5. Si el proyecto requiere habilitar la función por Dashboard, confirmar que su despliegue conserva `verify_jwt` y la configuración de orígenes. No es necesario ejecutar SQL ni cambiar migraciones/RLS.
6. Desde la aplicación, con una cuenta cliente autorizada y conexión, probar texto, fotografía y audio. La ausencia de una API key/despliegue produce un error comprensible y no bloquea el formulario manual.

No se ejecutó el despliegue desde esta sesión: Supabase CLI y `GEMINI_API_KEY` no están configurados aquí.

## Pruebas automatizadas

Desde la raíz, con Node que admita `--experimental-strip-types`:

```powershell
npm run test:asistente
npm run check:asistente
npm run check
npm run build
git diff --check
```

Las pruebas usan respuestas y llamadas HTTP simuladas; no requieren ni contienen una clave real. Cubren:

- Opciones del servidor sincronizadas con las listas reales del formulario.
- Texto, imagen y audio inline; firma/tipo/tamaño y rechazo de archivos inválidos.
- Autenticación ausente (`401`), perfil no cliente y origen no autorizado.
- Respuesta JSON inválida o valores no disponibles de Gemini.
- `store: false`, respuesta estructurada y ausencia de endpoints de escritura/almacenamiento de archivos.
- Aplicación de propuesta sobre una copia de características, preservando cliente, nombre y campos existentes que la IA no propuso.

La automatización no comprueba disponibilidad real del modelo, facturación, retención aplicada al proyecto, despliegue, CORS remoto ni comportamiento visual con tecnología asistiva. No hay un límite de solicitudes persistente por usuario; antes de habilitar para uso público, configurar controles de cuota/presupuesto de Gemini y valorar un mecanismo de rate limit apropiado. Estas comprobaciones quedan pendientes de la configuración manual y pruebas en el navegador.

## Evidencias a recopilar después del despliegue

1. `asistente-texto-propuesta.png`: entrada de texto y propuesta revisada.
2. `asistente-fotografia-propuesta.png`: fotografía de referencia y campos sugeridos.
3. `asistente-audio-propuesta.png`: audio y campos sugeridos.
4. `asistente-aplicar-y-guardar.png`: propuesta aplicada, cambios manuales y guardado explícito.
5. `asistente-fallo-y-modo-manual.png`: función temporalmente indisponible y formulario manual disponible.

No hay capturas del asistente confirmadas todavía. No fotografiar tokens, credenciales, rostro/datos personales no autorizados ni contenido real de usuarios.
