# Asistente con IA — Hito 3

> Estado vigente (6 de diciembre de 2026): Gemini 3.5 Flash Lite es el modelo
> principal y Gemini 3.1 Flash Lite el respaldo. El failover está cubierto por
> pruebas automatizadas; las llamadas reales documentadas abajo respondieron
> con el modelo principal. No se afirma que el respaldo se haya activado en
> producción.

## Alcance y arquitectura

El asistente ofrece tres entradas en **Personalizar corte**: texto libre, una fotografía de referencia o un archivo de audio describiendo el corte. Gemini propone valores para los campos existentes: estilo base, degradado, longitud, textura, diseño lateral, nuca, barba y observaciones.

```text
Formulario Svelte
  └─ cliente autenticado Supabase JS
      └─ Edge Function `asistente` (JWT + perfil cliente)
          ├─ consulta de solo lectura a `estilos_base`
          └─ Gemini Interactions API (`gemini-3.5-flash-lite`;
             respaldo `gemini-3.1-flash-lite`; `store: false`)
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

Google documenta `gemini-3.6-flash` como modelo estable con entradas de texto, imagen, video, audio y PDF. El nivel gratuito está disponible, pero las cuotas efectivas dependen del proyecto y se consultan en AI Studio. La documentación también mantiene `generateContent` como una API soportada, aunque legacy; se conserva Interactions API por ser la interfaz recomendada y permitir `store: false`. La petición real anterior con `gemini-4-hydrogen` devolvió HTTP 400 y la petición mínima de ese modelo devolvió HTTP 503; por ello se cambió a `gemini-3.6-flash`.

La función `asistente` se desplegó con `verify_jwt = true`. El secreto `ASISTENTE_ALLOWED_ORIGINS` se actualizó para añadir `https://corte-ideal.onrender.com` y conservar los cuatro orígenes locales; un preflight desde producción respondió HTTP 204 con el origen exacto. Sin sesión, la puerta de enlace rechazó el POST con HTTP 401. Los valores de `GEMINI_API_KEY` y de los demás secretos no se leyeron. La primera solicitud autenticada recibió HTTP 200 de Gemini, pero la función devolvió 502 al intentar leer `output_text`; el evento runtime sanitizado fue `asistente_gemini_invalid_response { httpStatus: 200 }`. Se corrigió la extracción según `steps[].content[].text`, exigiendo estado `completed`, y se redesplegó. La clave pública de Supabase en el bundle ya coincide con la configuración local y los catálogos públicos cargan. En la primera comprobación posterior al despliegue no había una sesión autorizada; la verificación autenticada posterior se registra abajo.

### Pruebas reales en navegador (6 de diciembre de 2026)

Con una sesión cliente autenticada y contenido sintético se verificó:

- **Texto:** Gemini generó una propuesta estructurada. Antes de aplicarla, la interfaz indicó que aún no se había aplicado ni guardado. Se aplicó, se editó manualmente el campo de observaciones y se guardó explícitamente en Supabase el diseño `QA Gemini texto 2026-12-06`; la interfaz confirmó el estado `Personalizado` y sincronizado.
- **Fotografía:** se adjuntó una ilustración sintética PNG. Se recibieron ocho campos con opciones disponibles del formulario. No se aplicó ni guardó la propuesta; el conteo de filas visibles de la vista permaneció en 17 antes y después.
- **Audio:** se adjuntó un WAV de voz sintetizada con una descripción de corte. Se recibieron siete campos válidos. Tampoco se aplicó ni guardó la propuesta; el conteo de filas visibles permaneció en 17 antes y después.
- **Respaldo manual:** al desconectar el navegador, el asistente mostró que requiere conexión y el formulario manual siguió disponible; se verificó por separado el guardado local offline.

La aplicación de propuestas de imagen/audio no se probó porque se revisaron y descartaron. No se usaron imágenes ni voces de personas reales. Las capturas muestran solo la región del asistente o la fila sintética guardada; no incluyen la cuenta ni datos de pago. La cuota y el tratamiento del proveedor no se verifican con estas pruebas.

El código de diagnóstico no registra prompts, archivos, mensajes brutos del proveedor ni claves. La prueba anterior del texto `corte cr7` también produjo una propuesta; no se modificaron el modelo, la API key ni la integración durante estas comprobaciones.

### Diagnóstico y mitigación de estabilidad (6 de diciembre de 2026)

La documentación oficial vigente consultada indica:

- Gemini Interactions define `503 service_unavailable` como servicio temporalmente sobrecargado o no disponible y recomienda reintentar con espera exponencial. Los errores `400` y `401` corresponden a solicitudes inválidas o autenticación y no deben reintentarse.
- Las cuotas de Gemini se aplican por proyecto y dependen del modelo, el nivel y el estado de la cuenta; las cifras activas se consultan en AI Studio y no están garantizadas. Por eso no se asume una cuota fija para ejecutar pruebas consecutivas.
- `gemini-3.6-flash` sigue siendo un modelo estable para producción y admite entradas de texto, imagen, video, audio y PDF. `gemini-3.8-flash` también figura como estable y multimodal, pero su ficha no admite `thinking_level: minimal`, que es la configuración actual. No se cambió el modelo ni se añadió un respaldo no verificado.
- Supabase documenta para Edge Functions un máximo de 256 MiB de memoria, 2 s de CPU y 150 s de duración de pared en Free (400 s en Pro); el timeout de inactividad de una solicitud es 150 s. HTTP 546 identifica `WORKER_RESOURCE_LIMIT`; los registros deberían indicar el recurso concreto.

En el panel de Supabase observado durante esta revisión, la función estaba en Free y reportaba 12 invocaciones, 25 % de respuestas 5xx, duración media 16,892 s y máxima 92,912 s. Las métricas de la función mostraban CPU máxima de 69 ms y memoria media de 2 MiB; el panel del proyecto también advertía alto uso de CPU. Los eventos disponibles incluían HTTP 546 a las 15:04:49 y HTTP 502 a las 15:07:45 y 15:17:15; el registro sanitizado de proveedor mostraba Gemini HTTP 503. Según Supabase, el 546 es un límite de recurso, pero el registro consultable no atribuye ese evento a memoria, CPU o duración en particular. El máximo observado de 92,912 s está por debajo de los 150 s documentados y no demuestra por sí solo qué recurso disparó ese 546.

La implementación anterior daba a Gemini hasta 120 s después de cuatro consultas/validaciones de Supabase, cada una con timeout de 10 s: el peor caso podía sumar 160 s antes de procesamiento final y superar el límite Free. Además, el handler traducía cualquier HTTP no exitoso de Gemini, incluido 503, a 502, ocultando que el origen era el proveedor.

La mitigación implementada localmente mantiene Gemini 3.6 Flash y la API key exclusivamente en Supabase:

- Gemini dispone ahora de hasta 25 s por intento y 75 s en total, con un máximo de dos reintentos adicionales, esperas progresivas de 1 y 2 s y respeto de `Retry-After` solo si cabe en el presupuesto. Errores transitorios agotados se devuelven como HTTP 503; errores permanentes no se reintentan.
- Las consultas de validación pueden consumir hasta 40 s en conjunto y Gemini hasta 75 s: 115 s para las llamadas remotas explícitamente limitadas. El timeout cliente de 140 s deja margen para el procesamiento del cuerpo y la respuesta, y permanece por debajo del límite de 150 s de Supabase Free; un cliente lento o una saturación externa todavía pueden agotar ese margen.
- El navegador codifica multimedia con `FileReader` en vez de mantener simultáneamente copias `ArrayBuffer`, cadena binaria y Base64. La Edge Function valida la longitud Base64 completa y decodifica solo el prefijo necesario para verificar la firma del archivo; Gemini recibe los mismos bytes originales, sin recomprimir ni reducir calidad.
- Los errores del proveedor siguen registrándose sin mensajes brutos ni datos del usuario; los códigos seguros en formato `snake_case` ahora se normalizan para reconocer categorías como `SERVICE_UNAVAILABLE`.

Esto reduce el riesgo de que los reintentos consuman el límite de duración, pero no puede garantizar disponibilidad de Gemini ni eliminar la carga alta de CPU advertida por Supabase. Si vuelve a aparecer un 546, hay que consultar el `sb-error-code` y el registro runtime correlacionado para identificar el recurso exacto. Los límites activos de Gemini también deben verificarse en AI Studio antes de una campaña de solicitudes; la documentación pública no fija una cifra por proyecto ni garantiza capacidad.

Fuentes oficiales consultadas:

- [Errores de Gemini Interactions](https://aistudio.google.com/docs/api-errors)
- [Estrategia de reintentos de Gemini](https://aistudio.google.com/docs/troubleshooting#retry-strategy)
- [Cuotas y límites por proyecto de Gemini](https://aistudio.google.com/docs/rate-limits)
- [Modelo Gemini 3.6 Flash](https://aistudio.google.com/docs/models/gemini-3.6-flash)
- [Modelo Gemini 3.8 Flash](https://aistudio.google.com/docs/models/gemini-3.8-flash)
- [Límites de Supabase Edge Functions](https://supabase.com/docs/guides/functions/limits)
- [Códigos HTTP de Supabase Edge Functions](https://supabase.com/docs/guides/functions/status-codes)

### Cambio de modelos y resultados actuales (6 de diciembre de 2026)

El proyecto usa ahora `gemini-3.5-flash-lite` como modelo principal y
`gemini-3.1-flash-lite` como respaldo, ambos mediante Interactions API con
respuesta JSON estructurada y `store: false`. Se retiró
`thinking_level`, que no es necesario para estas solicitudes. La clave sigue
exclusivamente en los secretos de Supabase; no se leyeron ni cambiaron claves.
No se activó facturación. Los límites mostrados en AI Studio y comunicados por
el responsable para ambos modelos son 15 RPM, 250.000 TPM y 500 RPD.

El presupuesto de Gemini se limita a 75 segundos: el principal dispone de
hasta 50 segundos, una repetición adicional tras un error transitorio y una
pausa base de 1 segundo; el respaldo dispone de la reserva restante (25
segundos) y un intento. Se respeta `Retry-After` para errores 503 solo si cabe
en el presupuesto. Un 429 no provoca una repetición del mismo modelo: se intenta
el respaldo una vez. Los errores permanentes de autenticación o solicitud no
activan el failover. Si el proveedor identifica agotamiento diario, no se
reintenta el principal. El límite total sigue por debajo del máximo documentado
de 150 segundos de ejecución para Supabase Free; el timeout del cliente deja
margen para procesar la respuesta.

Después del despliegue autorizado de `asistente` (versión 10, `verify_jwt`
activo), se realizaron cinco solicitudes consecutivas por modalidad en
producción, espaciadas para respetar 15 RPM. Las 15 devolvieron HTTP 200 y los
registros sanitizados identificaron el modelo principal:

| Modalidad | HTTP | Latencias de las cinco solicitudes (ms) |
|---|---|---|
| Texto | 200 × 5 | 4356, 1985, 1780, 1689, 1632 |
| Fotografía PNG sintética | 200 × 5 | 2178, 1640, 1790, 1835, 2008 |
| Audio WAV sintético | 200 × 5 | 2246, 3201, 1815, 2253, 1884 |

Se hicieron llamadas reales adicionales para obtener las capturas: texto
HTTP 200 (3147 ms), fotografía HTTP 200 (3166 ms) y audio HTTP 200 (2426 ms).
Las propuestas de fotografía y audio se revisaron sin guardar. En el flujo de
texto se aplicó la propuesta, se editó y se guardó explícitamente el diseño
sintético `QA Gemini Lite CR7 1796591022111`; la aplicación indicó que quedó
sincronizado con Supabase. Gemini no guarda automáticamente las propuestas.
Las capturas actuales del resultado están en
`capturas/asistente-texto-gemini-lite.png`,
`capturas/asistente-fotografia-gemini-lite.png` y
`capturas/asistente-audio-gemini-lite.png`.

La suite `test:asistente` contiene 21 casos; incluye failover por 503 y 429,
cuota diaria, `Retry-After`, fallos permanentes y límites de presupuesto. Estas
pruebas simulan respuestas de proveedor para ejercer el respaldo. Ningún error
real activó el modelo alternativo durante las solicitudes de producción, por
lo que su disponibilidad está verificada por pruebas automatizadas, no por una
respuesta en vivo del respaldo. También pasaron `npm run check:asistente`,
`npm run check` (cero errores y advertencias), `npm run build`,
`npm run test:offline` (4/4), `npm run test:analitica` (3/3),
`npm run test:tracking` (3/3) y `git diff --check`.

Render no requiere un cambio de frontend para este ajuste: las solicitudes
autenticadas se ejecutaron contra `https://corte-ideal.onrender.com/`; el
cliente no se modificó. No se volvió a desplegar Supabase durante esta
verificación.

- [Modelo Gemini 3.5 Flash Lite](https://aistudio.google.com/docs/models/gemini-3.5-flash-lite)
- [Modelo Gemini 3.1 Flash Lite](https://aistudio.google.com/docs/models/gemini-3.1-flash-lite)
- [Códigos de error de Supabase Edge Functions](https://supabase.com/docs/guides/functions/error-codes)

El primer intento de despliegue desde la CLI quedó detenido por el control de consentimiento y no cambió el proyecto. Posteriormente, el usuario confirmó que autorizó y ejecutó manualmente el despliegue de la Edge Function y el push normal de la rama. El estado actual de ambas publicaciones se verificó por separado en la continuación documentada al final de este archivo.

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

Las pruebas usan respuestas y llamadas HTTP simuladas; no requieren ni contienen una clave real. En esta revisión pasaron 19/19: cubren 503 y 429 transitorios, espera progresiva y `Retry-After`, límite de intentos/presupuesto, rechazo sin reintentos de errores permanentes, clasificación sanitizada de errores y entradas de texto/imagen/audio.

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

### Verificación de despliegues y pruebas locales (6 de diciembre de 2026)

- Render muestra el servicio estático `corte-ideal` en la rama `hito3-pago`,
  con el commit `2ad16d9` como último despliegue exitoso y estado `Live`. El
  bundle servido incluye los marcadores de la corrección del cliente (lectura
  multimedia mediante `FileReader` y timeout compilado de 140 segundos). La
  reconstrucción local genera `index-CC9KLrtF.js`, mientras el HTML publicado
  referenciaba `index-Cg_npkpW.js`; el panel de Render confirma el commit activo
  y los marcadores del bundle confirman esos cambios, aunque los nombres de
  bundle no coinciden.
- Supabase CLI informa que `asistente` está `ACTIVE`, versión 9, actualizada
  el `2026-12-06T20:36:55Z`. La fuente descargada en un directorio temporal
  aislado coincide byte por byte con `supabase/functions/asistente/handler.ts`
  (SHA-256 `A164D9F3A2B838EE3AA063844C80BE6DB4EF7F62D1241FDE690466E7773BEF6B`);
  confirma el modelo existente, 25 segundos por intento, 75 segundos totales,
  dos reintentos adicionales y respeto de `Retry-After`. No se leyeron los
  secretos.
- Supabase sigue mostrando el plan Free y una alerta de uso elevado de CPU a
  nivel del proyecto. La descarga confirma el código desplegado, pero no
  demuestra por sí sola el comportamiento runtime de una solicitud nueva.
- El panel de AI Studio para límites activos exige iniciar sesión. La
  documentación oficial indica que RPM, TPM y RPD son específicos del proyecto,
  dependen del nivel y pueden variar; no se pudo consultar la cuota real de la
  clave configurada. Por este motivo no se enviaron nuevas solicitudes
  facturables o sujetas a una cuota no verificada.
- Se ejecutaron `npm run test:asistente` (19/19), `npm run check:asistente`,
  `npm run check` (cero errores y advertencias), `npm run build` y
  `git diff --check`; todos finalizaron correctamente.
- En esta continuación no se ejecutaron las 15 solicitudes reales posteriores
  al despliegue ni se midieron códigos/tiempos de producción; tampoco se
  generaron capturas nuevas ni se guardó otro diseño en la cuenta cliente. Las
  pruebas y capturas anteriores de este documento son evidencia histórica y no
  se presentan como verificación de la versión recién publicada. Para
  continuar, hace falta una sesión autorizada de Google AI Studio para leer la
  cuota activa.

### Revisión de cuota gratuita (6 de diciembre de 2026, 15:44 -05:00)

- Se volvió a abrir AI Studio en el navegador; sigue mostrando el formulario
  de inicio de sesión y no presenta los límites del proyecto. La cuota gratuita
  activa y cualquier facturación vinculada no pudieron comprobarse.
- El resumen de Supabase indica cero invocaciones desde el último despliegue y
  ningún error posterior. La alerta de uso elevado de CPU a nivel de proyecto
  continúa visible.
- El usuario autorizó aplicar, editar y guardar un diseño sintético de prueba,
  y solicitó expresamente no generar cargos. No se envió ninguna solicitud
  Gemini ni se escribió un diseño mientras no se pueda confirmar la cuota
  gratuita disponible.
- Siguen pendientes las 15 solicitudes reales, sus estados HTTP y tiempos, la
  verificación de guardado posdespliegue y capturas nuevas. Para ejecutarlas
  hace falta iniciar sesión en AI Studio desde el navegador compartido, revisar
  los límites del proyecto y continuar solo si hay cuota gratuita suficiente;
  no se debe compartir contraseña, código de verificación ni API key.
