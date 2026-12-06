# Asistente con IA — Hito 3

## Alcance y arquitectura

El asistente ofrece tres entradas en **Personalizar corte**: texto libre, una fotografía de referencia o un archivo de audio describiendo el corte. Gemini propone valores para los campos existentes: estilo base, degradado, longitud, textura, diseño lateral, nuca, barba y observaciones.

```text
Formulario Svelte
  └─ cliente autenticado Supabase JS
      └─ Edge Function `asistente` (JWT + perfil cliente)
          ├─ consulta de solo lectura a `estilos_base`
          └─ Gemini Interactions API (`gemini-3.6-flash`, `store: false`)
```

- El navegador invoca la Edge Function usando la sesión de Supabase. La función vuelve a validar el token con Auth, exige un perfil cliente único mediante `hito3_obtener_mi_cliente()` y rechaza usuarios que también tengan perfil de barbería mediante `hito3_obtener_mi_barberia()`.
- La función consulta los nombres actuales de `estilos_base` con la clave pública; no emplea `service_role`.
- La entrada multimedia se envía inline a Gemini; no se usa Files API ni se guarda el archivo en Storage, tablas o una cola local.
- La función construye un esquema de respuesta con opciones enumeradas desde el catálogo real y listas cerradas equivalentes a `src/lib/diseños.ts`. Rechaza campos extra, valores inventados y respuestas mal formadas.
- La respuesta REST de Interactions se acepta solo con `status: "completed"` y se extrae de los bloques de texto en `steps[].content[]` de tipo `model_output`. `output_text` es una comodidad del SDK y no se asume en la respuesta REST.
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
- [Modelo Gemini 3.6 Flash](https://aistudio.google.com/docs/models/gemini-3.6-flash)
- [Interactions API](https://aistudio.google.com/docs/interactions-overview)
- [GenerateContent API](https://aistudio.google.com/api-reference/generate-content)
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
   - `ASISTENTE_ALLOWED_ORIGINS`: orígenes exactos separados por coma. En producción incluye `https://corte-ideal.onrender.com`; se conservaron `http://127.0.0.1:4173`, `http://localhost:4173`, `http://127.0.0.1:5173` y `http://localhost:5173`. No uses `*`.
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

Google documenta `gemini-3.6-flash` como modelo estable con entrada de texto, imagen y audio y nivel gratuito estándar. La documentación también mantiene `generateContent` como una API soportada, aunque legacy; se conserva Interactions API por ser la interfaz recomendada y permitir `store: false`. La petición real anterior con `gemini-4-hydrogen` devolvió HTTP 400 y la petición mínima de ese modelo devolvió HTTP 503; por ello se cambió a `gemini-3.6-flash`.

La función `asistente` se desplegó con `verify_jwt = true`. El secreto `ASISTENTE_ALLOWED_ORIGINS` se actualizó para añadir `https://corte-ideal.onrender.com` y conservar los cuatro orígenes locales; un preflight desde producción respondió HTTP 204 con el origen exacto. Sin sesión, la puerta de enlace rechazó el POST con HTTP 401. Los valores de `GEMINI_API_KEY` y de los demás secretos no se leyeron. La primera solicitud autenticada recibió HTTP 200 de Gemini, pero la función devolvió 502 al intentar leer `output_text`; el evento runtime sanitizado fue `asistente_gemini_invalid_response { httpStatus: 200 }`. Se corrigió la extracción según `steps[].content[].text`, exigiendo estado `completed`, y se redesplegó. La clave pública de Supabase en el bundle ya coincide con la configuración local y los catálogos públicos cargan. En la primera comprobación posterior al despliegue no había una sesión autorizada; la verificación autenticada posterior se registra abajo.

### Pruebas reales en navegador (6 de diciembre de 2026)

Con una sesión cliente autenticada y contenido sintético se verificó:

- **Texto:** Gemini generó una propuesta estructurada. Antes de aplicarla, la interfaz indicó que aún no se había aplicado ni guardado. Se aplicó, se editó manualmente el campo de observaciones y se guardó explícitamente en Supabase el diseño `QA Gemini texto 2026-12-06`; la interfaz confirmó el estado `Personalizado` y sincronizado.
- **Fotografía:** se adjuntó una ilustración sintética PNG. Se recibieron ocho campos con opciones disponibles del formulario. No se aplicó ni guardó la propuesta; el conteo de filas visibles de la vista permaneció en 17 antes y después.
- **Audio:** se adjuntó un WAV de voz sintetizada con una descripción de corte. Se recibieron siete campos válidos. Tampoco se aplicó ni guardó la propuesta; el conteo de filas visibles permaneció en 17 antes y después.
- **Respaldo manual:** al desconectar el navegador, el asistente mostró que requiere conexión y el formulario manual siguió disponible; se verificó por separado el guardado local offline.

La aplicación de propuestas de imagen/audio no se probó porque se revisaron y descartaron. No se usaron imágenes ni voces de personas reales. Las capturas muestran solo la región del asistente o la fila sintética guardada; no incluyen la cuenta ni datos de pago. La cuota y el tratamiento del proveedor no se verifican con estas pruebas.

El código de diagnóstico no registra prompts, archivos, mensajes brutos del proveedor ni claves. La prueba anterior del texto `corte cr7` también produjo una propuesta; no se modificaron el modelo, la API key ni la integración durante estas comprobaciones.

### Verificación de producción en esta revisión

Con la sesión de cliente autenticada en `https://corte-ideal.onrender.com/` se
repitieron las tres modalidades con contenido sintético. Las propuestas se
revisaron y descartaron; ninguna se aplicó ni se guardó.

| Modalidad | Resultado real |
| --- | --- |
| Texto (`corte estilo CR7`) | HTTP 200; propuesta visible con 4 campos. |
| Fotografía (PNG sintético) | Una solicitud falló en el gateway con HTTP 546; el evento sanitizado registró Gemini HTTP 503. Una solicitud posterior e independiente respondió HTTP 200 con 7 campos. |
| Audio (WAV sintético) | Una solicitud falló con HTTP 502; el evento sanitizado registró Gemini HTTP 503. Una solicitud posterior e independiente respondió HTTP 200 con 4 campos. |

Las fallas iniciales mostraron la alternativa manual. El éxito de una solicitud
posterior no demuestra que esa misma solicitud se recuperara automáticamente.
La recuperación de HTTP 503, `Retry-After`, fallos de transporte y el límite de
intentos se verifica con pruebas automatizadas simuladas; no se provocó una
falla transitoria controlada en producción. No se modificaron datos de cliente,
el modelo ni las credenciales, y no se consultó ni imprimió ningún secreto.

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

La automatización no comprueba la cuota futura, facturación, retención aplicada al proyecto ni comportamiento visual con tecnología asistiva. En una sesión anterior, una propuesta textual se aplicó, modificó y guardó; en la repetición documentada arriba, las tres propuestas se descartaron sin guardarlas. No hay un límite de solicitudes persistente por usuario; antes de habilitar para uso público, configurar controles de cuota/presupuesto de Gemini y valorar un mecanismo de rate limit apropiado.

## Verificación de migración offline

Se abrió el build de preview en `http://127.0.0.1:4175` y se cargó un único diseño sintético en el `localStorage` de ese origen aislado. Tras recargar, el diseño seguía en `localStorage`, se encontró una copia idéntica en IndexedDB (`corte-ideal-offline`, almacén `disenos`, ámbito `dispositivo`) y no apareció el aviso de fallo de migración. Con la página bajo modo offline del navegador, la aplicación se recargó desde el Service Worker y el diseño siguió visible; las peticiones remotas fallaron como se esperaba mientras no había conexión. Después se eliminó únicamente ese registro sintético de prueba y su clave local. En la sesión autenticada de `4173`, una recarga posterior no mostró alertas de IndexedDB, `DataCloneError` ni migración. La prueba aislada valida la copia local y la carga del shell con caché; no valida por sí sola sincronización offline con Supabase ni conflictos remotos.

## Evidencias disponibles y pendientes

1. `capturas/asistente-fotografia-propuesta.png`: captura previa válida de una propuesta desde ilustración sintética.
2. `capturas/asistente-audio-propuesta.png`: captura previa válida de una propuesta desde voz sintetizada.

Las dos capturas anteriores no corresponden a las solicitudes exitosas de esta
repetición. Aunque texto, fotografía y audio produjeron propuestas exitosas en
esta revisión, no se pudo persistir una captura nueva legible: los PNG
exportados por la automatización estaban vacíos o recortados y se retiraron para
no presentarlos como evidencia. Siguen pendientes capturas actuales de texto,
fotografía y audio, además de `capturas/asistente-texto-guardado.png`. La
generación, aplicación, edición y guardado textual se había comprobado en una
sesión anterior; también existe el diseño sintético
`QA Gemini texto 2026-12-06` en Supabase. `capturas/acceso-cliente-listo.png`
solo documenta la pantalla de acceso, no una sesión autenticada. No fotografiar
tokens, credenciales, rostros/datos personales no autorizados ni contenido
real de usuarios.
