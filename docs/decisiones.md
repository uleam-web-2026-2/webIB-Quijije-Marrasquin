# Decisiones de diseño — Corte Ideal

## 1. Comportamiento a 360 px

**Decisión:** En pantallas estrechas, cada fila de la tabla se convierte en un bloque vertical. Cada `td` utiliza `data-label` para conservar el nombre del campo.

**Consecuencia concreta:** La persona que usa la pantalla puede revisar una cita de forma vertical sin producir desplazamiento horizontal de toda la página.

**Qué se pierde:** Se pierde parte de la comparación inmediata entre varias citas que proporciona una tabla tradicional. En móvil la información se presenta una cita por bloque.

## 2. Columnas del listado

**Decisión:** Se muestran únicamente Hora, Cliente, Servicio, Estado y Acción.

**Consecuencia concreta:** El barbero obtiene en una sola vista los datos necesarios para identificar la atención y conocer su estado, respetando el máximo de cinco columnas.

**Qué se pierde:** Quedan fuera otros datos posibles como teléfono, precio, notas o el detalle completo del diseño personalizado. Esos datos podrán consultarse en una pantalla posterior.

## Semana 10 · Sesión y almacenamiento seguro

**Decisión:** La persistencia, renovación y cierre de sesión se delegan a Supabase JS. Al restaurar una sesión, la aplicación valida al usuario con el servidor; si la sesión es rechazada o no coincide, limpia el estado autenticado de la interfaz y elimina la sesión local mediante la API de Supabase.

**Riesgo:** La persistencia de sesión del cliente puede utilizar `localStorage`, que es accesible a JavaScript y puede quedar expuesto ante una vulnerabilidad XSS.

**Mitigación:** No se guardan tokens ni contraseñas en almacenamiento propio ni se escriben en consola. La interfaz debe evitar inyecciones, conservar el escape de texto de Svelte y no renderizar contenido no confiable como HTML.

## Semana 10 · concurrencia

### La copia vieja

**Alternativas consideradas:**

1. Actualizar siempre por `id_diseno` y recargar la lista después. Se descartó porque una lectura posterior no evita que el UPDATE incondicional sobrescriba silenciosamente el estado más nuevo.
2. Agregar una columna de versión o comparar `actualizado_en`. Se descartó para esta fase porque requiere una migración de esquema y una estrategia de versión/precisión temporal adicional.
3. Actualizar atómicamente por `id_diseno` y por el `estado_diseno` que la interfaz leyó. Se eligió porque usa la fila cargada como precondición en una sola petición; si ya cambió, no se modifica ninguna fila y la interfaz ofrece recargar.

**Prueba con RLS:** Las políticas actuales no permiten que dos propietarios distintos escriban el mismo diseño. Para reproducir la copia vieja sin ampliar RLS, abrir dos sesiones autorizadas del mismo propietario (por ejemplo, el mismo usuario en dos navegadores): cargar el diseño en ambas, cambiar su estado desde la sesión B y luego intentar cambiarlo desde la copia sin recargar de A.

## Semana 10 · dónde vive cada cosa

| Dato | Clase | Dónde vive | Por qué ahí | Qué arriesga |
|---|---|---|---|---|
| Diseño remoto | Persistente y compartido | Supabase, tabla `public.disenos_corte` | RLS aplica la propiedad en el servidor; es la fuente de verdad entre sesiones. | Cambios no autorizados si permisos o políticas se amplían incorrectamente; errores de red pueden impedir confirmar una operación. |
| Sesión/token | Credencial de autenticación | Persistencia administrada por Supabase JS en el navegador; validación del usuario en Supabase Auth | SDK mantiene renovación y ciclo de sesión; la aplicación no crea almacenamiento paralelo. | `localStorage` es accesible desde JavaScript y puede quedar expuesto ante XSS. No guardar tokens manualmente ni imprimirlos. |
| Filtro | Preferencia de interfaz | `localStorage` del navegador | Debe sobrevivir recargas y no es dato de negocio ni fuente de autorización. | Puede ser manipulado o no estar disponible; validar valores desconocidos y usar `Todos` como alternativa. |
| Borrador | Preferencia temporal del formulario | `sessionStorage` de la pestaña | Se restaura en la misma pestaña y se separa de diseños remotos y del almacenamiento persistente local. Solo guarda opciones cerradas de corte. | Se pierde al cerrar la pestaña y sigue siendo accesible a JavaScript; no persistir credenciales, nombre del cliente ni texto libre. |

## Declaración de uso de IA — documentación de evidencias

Se utilizó asistencia de inteligencia artificial para organizar y revisar la documentación de las pruebas. Las pruebas y capturas descritas fueron realizadas y verificadas manualmente.

## Hito 3 — decisiones de preparación

### Operación offline y conflictos

**Decisión:** la operación offline será guardar o actualizar un diseño propio de un cliente autenticado. Los cambios pendientes se almacenarán en IndexedDB separados por usuario, conservarán un identificador idempotente y se sincronizarán automáticamente al recuperar conexión.

**Regla de conflicto:** el servidor aceptará una actualización únicamente si sigue perteneciendo al mismo cliente, permanece en estado editable (`Borrador` o `Personalizado`) y conserva la versión que originó la operación offline. La comprobación y escritura deben ser atómicas. Si la precondición falla, no sobrescribir el servidor: conservar el conflicto, mostrar la versión remota y permitir al cliente reaplicar manualmente sus cambios si el estado continúa editable. Un diseño finalizado no se reabre. La barbería no modifica diseños de clientes y sus decisiones sobre envíos requieren conexión.

**Estado:** IndexedDB, los borradores por cuenta y la cola persistente están implementados en el cliente. Cada operación conserva un UUID estable, el usuario propietario, el diseño, la versión esperada, los intentos y el estado. La interfaz mantiene separadas la copia local y la confirmación remota. La cola valida la sesión con Supabase, procesa únicamente la partición del usuario, limita los reintentos y conserva el payload tras el primer intento para que la idempotencia no pueda reutilizarse con datos distintos.

La migración `docs/hito3/migraciones/002_sincronizacion_offline.sql` prepara la RPC idempotente y la precondición atómica de versión. Según confirmación del responsable, las migraciones 001 y 002 se ejecutaron manualmente en Supabase y devolvieron `Success. No rows returned`; no se volvieron a ejecutar. El 6 de diciembre de 2026 se verificaron el encolado offline, dos sincronizaciones reales confirmadas por Supabase y la resolución explícita de un conflicto con diseños sintéticos. En `QA Conflict 2026-12-06`, la RPC devolvió HTTP 504 después de 125 segundos; los registros disponibles mostraron la discrepancia de versión SQLSTATE `40001`, pero no se pudo confirmar si un bloqueo causó la demora. El cliente recuperó la versión remota con consultas sujetas a RLS, preservó la copia local y permitió reaplicarla. La primera reaplicación encontró un `DataCloneError` al persistir un objeto reactivo de Svelte; se corrigió copiando `datos` a un objeto simple. Después, la nueva operación se confirmó con HTTP 200 y el conflicto anterior quedó como resuelto en el historial. Ver resultados y limitaciones en `docs/hito3/sincronizacion-offline.md`. La migración de `localStorage` es idempotente y verifica la lectura completa antes de considerar finalizada la copia; nunca borra el origen. En una prueba aislada de navegador se verificó la copia idéntica a IndexedDB, la conservación de `localStorage` y la visualización tras recargar sin conexión mediante el Service Worker; se retiraron luego únicamente los datos sintéticos.

### Pago exclusivamente online

**Decisión:** el pago será exclusivamente una simulación online, habilitada para un envío aceptado cuyo costo sea mayor que cero. `Pagado` será estado de pago separado de los estados de envío; solo el resultado exitoso validado podrá establecerlo, nunca una selección manual. No se aceptarán tarjetas reales ni se almacenarán PAN, vencimiento o código de seguridad.

**Estado:** el responsable informa que 001–004 se aplicaron manualmente. La prueba real identificó SQLSTATE 42702 por la variable PL/pgSQL `usuario_id` ambigua en las RPC de envío y respuesta definidas en 001; después de aplicar 004, el responsable reportó el envío, aceptación y pago simulado de una solicitud de prueba. También informa que el SELECT devolvió una fila y `pago_correcto = true`, que la repetición idempotente SQL con `ROLLBACK` dejó `filas_con_referencia = 1` y `pago_sigue_igual = true`, y que el escenario rechazado conservó el envío `Aceptado`/pago `Pendiente` con los datos de pago nulos. No se repitió la solicitud idempotente por HTTP. El costo de USD 10.00 y el pago de USD 9.00 con BIENVENIDA10 son datos de prueba, no un precio comercial ni un cobro real.

### Lit y aplicación de pago independiente

**Decisión:** construir el elemento web `modulo-pago` con Lit y TypeScript dentro de `modulo-pago/`, con dependencias, compilación y publicación independientes. La aplicación principal lo cargará como módulo ES. Los atributos y eventos oficiales, y la estructura de `detail`, se especifican en `docs/hito3_hoja.md` §5 y deben coincidir exactamente con el código posterior.

**Estado:** módulo Lit/TypeScript, build independiente, demostración ficticia e integración dinámica implementados. Está publicado en `https://corte-ideal-pago.onrender.com/modulo-pago.js`, separado de la aplicación `https://corte-ideal.onrender.com`. Las dos rutas respondieron HTTP 200 por HTTPS. La auditoría encontró que el archivo JavaScript no devolvía CORS en producción; el Blueprint ahora limita `Access-Control-Allow-Origin` al origen de la aplicación y se verificará tras el despliegue automático. El contrato automatizado verifica los eventos, la referencia UUID, el cupón, la elegibilidad, la comprobación de conexión y la limpieza de los campos ficticios. `.env.local` está excluido de Git. El responsable reportó que la prueba SQL idempotente con `ROLLBACK` dejó una sola fila sin cambios y que el rechazo conservó el pago pendiente y sus campos nulos; no se repitió por HTTP. Los datos de tarjeta ficticia solo se usan en memoria y nunca se emiten, registran ni almacenan.

### Asistente con Gemini

**Decisión:** integrar Gemini mediante una Supabase Edge Function. La clave se mantendrá en secretos del servidor, nunca en el bundle del cliente. El asistente orientará la personalización y no alterará datos de negocio sin confirmación explícita.

**Estado:** la integración está desplegada mediante `supabase/functions/asistente/` y usa `gemini-3.6-flash`, documentado para entradas de texto, imagen y audio y con nivel gratuito estándar. Se conserva Interactions API con `store: false`; `generateContent` continúa soportada por Google, pero está marcada como legacy. La función valida JWT y perfil cliente, lee el catálogo público de estilos, limita contenido/tamaño y valida contra listas cerradas la respuesta JSON; no usa `service_role`, no escribe diseños ni almacena archivos. Los nombres de los secretos requeridos existen en Supabase, pero sus valores no se leyeron. Se verificaron CORS remoto y rechazo de solicitudes sin autenticación. La extracción REST se corrigió desde `steps[].content[].text`, exigiendo `status: completed`, tras un 502 real. El 6 de diciembre de 2026 se generaron propuestas reales con texto, una ilustración PNG sintética y voz WAV sintetizada. La propuesta textual se aplicó, se editó y se guardó explícitamente como diseño de prueba en Supabase; imagen y audio se revisaron sin aplicar ni guardar. El estado de la interfaz y el conteo de filas confirmaron que las propuestas no se guardan automáticamente. No se modificaron Gemini, el modelo ni la clave durante estas pruebas. La documentación de evidencias está en `docs/hito3/asistente-ia.md`. El código registra únicamente estado, categoría y rutas de campos sanitizadas para errores del proveedor; no registra prompts, archivos, mensajes brutos ni claves. El aviso visible informa sobre los datos enviados y distingue los términos de uso gratuito y de pago; `store: false` no se presenta como garantía de retención cero. La función falla cerrada ante la falta de autenticación, conexión o configuración, y el formulario manual permanece disponible.

**Consecuencia:** la función necesita el RPC de solo lectura `hito3_obtener_mi_cliente()` ya existente y lectura pública de `estilos_base`. Los nombres de los catálogos enumerados en el servidor se contrastan con las opciones del formulario mediante pruebas para evitar divergencias. El despliegue no demuestra por sí solo que la clave, la cuota, la facturación ni el tratamiento de datos del proyecto estén operativos o verificados.

**Privacidad:** el navegador envía a Supabase el texto o archivo seleccionado; la Edge Function reenvía a Gemini solo la entrada y los nombres de estilos necesarios, sin identidad ni credenciales. No se usa Files API ni se guardan los archivos en tablas o Storage. Las condiciones del proveedor dependen del servicio gratuito/de pago y de sus términos vigentes; revisar el aviso en la aplicación y `docs/hito3/asistente-ia.md` antes de habilitar para usuarios.

### Roles, perfiles y permisos

**Decisión:** las cuentas registradas reciben un perfil de cliente mediante trigger de Auth. El rol de barbería no se toma de metadatos modificables por el usuario: una persona administradora asocia el usuario Auth con una barbería. La aplicación obtiene el perfil propio por funciones RPC protegidas y falla de forma cerrada si detecta perfiles de cliente y barbería simultáneos o ninguno.

**Estado:** el cliente implementa los formularios y consultas previstas. Las migraciones se reportaron aplicadas; para una prueba se creó una cuenta de barbería separada y se vinculó administrativamente al registro existente, sin cambiar la cuenta cliente de Carlos. Otras cuentas de barbería requieren la misma asignación administrativa y verificación de rol único.

### Diseños y envíos remotos

**Decisión:** los diseños remotos se guardan y actualizan con precondición de versión, y solo recorren `Borrador → Personalizado → Finalizado`. Un diseño finalizado es inmutable. El envío exige diseño finalizado y se deduplica por diseño/barbería; la barbería solo puede responder una solicitud `Recibido` mediante RPC autorizada.

**Estado:** los formularios, consultas y llamadas RPC del cliente están implementados. Su validación depende de aplicar la migración y probar con cuentas de cliente/barbería asignadas. Los datos locales del taller siguen separados y no se importan automáticamente.

### Decisiones aún abiertas

**Privacidad y analítica:** se implementó en la aplicación un aviso con los seis apartados solicitados, consentimiento opcional de contacto y preferencia de Google Analytics controlada por consentimiento explícito. El consentimiento de contacto se almacena en `user_metadata` de Supabase Auth con fecha ISO y se puede retirar desde la cuenta. GA4 solo se carga si existe un ID válido y la persona lo acepta; el ID y el correo de privacidad no están configurados en este checkout. La integración omite identificadores, correos y texto libre. Los detalles de proveedores y sus condiciones deben revisarse antes de producción.

**Embudo:** se conserva el cupón para `ref=tiktok` y `ref=prueba` lo expone para la comprobación automática mediante un elemento visible con `data-cupon`, incluso antes de autenticarse. La migración incremental 005 modela una fila por cuenta con origen normalizado, llegada, registro y la primera conversión solo tras la confirmación de pago con cupón. RLS limita la lectura a la propia fila y no hay escritura directa del cliente. Fechas históricas no disponibles permanecen nulas. GA4 sigue condicionado a un ID válido y consentimiento explícito. La rúbrica original y sus anexos no están presentes en el repositorio para cotejar una nomenclatura oficial; no afirmar cumplimiento literal de eventos/fechas hasta verificar el archivo fuente.

**Publicación:** los sitios estáticos independientes están publicados: `https://corte-ideal.onrender.com` y `https://corte-ideal-pago.onrender.com`; el JavaScript del módulo responde en `/modulo-pago.js`. Las rutas se comprobaron por HTTPS con HTTP 200. Auth usa la URL principal como `Site URL`, conserva redirects locales y mantiene confirmación de correo habilitada. La función `asistente` acepta el origen productivo exacto junto con los orígenes locales; un preflight desde producción respondió 204 con el encabezado esperado y una solicitud no autenticada fue rechazada con 401. El módulo aún no entregaba cabecera CORS y Open Graph servía el host anterior al cambio; `render.yaml` e `index.html` se actualizaron para corregirlos y deben confirmarse después del despliegue automático. La app publicada responde `Invalid API key` al consultar Supabase: su `VITE_SUPABASE_PUBLISHABLE_KEY` compilada no coincide con la configuración local que sí funciona. El Dashboard de Render solicita iniciar sesión, así que queda pendiente corregir esa variable directamente en el servicio. No se registraron valores secretos.

**Pruebas con participantes:** el guion actualizado define tres tareas, consentimiento y tablas vacías para cinco códigos reservados y SUS. No hay personas reclutadas, consentimientos recibidos ni respuestas registradas. El texto exacto de los anexos A/B de la rúbrica no está disponible en el repositorio; cotejar antes de administrar el cuestionario o iniciar un estudio.
