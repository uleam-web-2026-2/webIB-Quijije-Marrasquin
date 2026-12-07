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

**Estado:** módulo Lit/TypeScript, build independiente, demostración ficticia e integración dinámica implementados. Está publicado en `https://corte-ideal-pago.onrender.com/modulo-pago.js`, separado de la aplicación `https://corte-ideal.onrender.com`. Ambas rutas responden HTTP 200 por HTTPS. En la comprobación de producción, el JavaScript devolvió `Access-Control-Allow-Origin: https://corte-ideal.onrender.com`, se importó como módulo desde la app y la demo emitió aprobación/rechazo con tarjetas ficticias y BIENVENIDA10; limpió los campos y no incluyó datos de tarjeta en eventos. Esta demo no ejecutó la RPC de pago ni confirmó un envío en Supabase. El contrato automatizado verifica eventos, referencia UUID, cupón, elegibilidad, conexión y limpieza. `.env.local` está excluido de Git. El reporte anterior de idempotencia SQL con `ROLLBACK` y rechazo remoto no se repitió por HTTP.

### Asistente con Gemini

**Decisión:** integrar Gemini mediante una Supabase Edge Function. La clave se mantendrá en secretos del servidor, nunca en el bundle del cliente. El asistente orientará la personalización y no alterará datos de negocio sin confirmación explícita.

**Estado:** la Edge Function `supabase/functions/asistente/` usa actualmente `gemini-3.5-flash-lite` como principal y `gemini-3.1-flash-lite` como respaldo automático. Mantiene Interactions API con `store: false`, JWT y validación del perfil cliente; no usa `service_role`, no escribe diseños ni almacena archivos. El timeout global de Gemini es 75 s con 50 s reservados al principal y 25 s al respaldo; se limita a un reintento del principal, se respeta `Retry-After` dentro del presupuesto y se evita repetir un modelo con cuota diaria agotada. El 6 de diciembre de 2026 se verificaron cinco solicitudes reales por cada modalidad (texto, PNG sintético y WAV sintético): 15/15 HTTP 200 con registros del modelo principal. También se aplicó, editó y guardó explícitamente el diseño sintético `QA Gemini Lite CR7 1796591022111`. Las pruebas automatizadas cubren el failover; no se activó en vivo durante las solicitudes de producción. Los secretos no se leyeron ni cambiaron y no se activó facturación. La documentación técnica y las latencias están en `docs/hito3/asistente-ia.md`. El código registra únicamente estado, categoría y rutas de campos sanitizadas para errores del proveedor; no registra prompts, archivos, mensajes brutos ni claves. `store: false` no se presenta como garantía de retención cero. La función falla cerrada ante la falta de autenticación, conexión o configuración, y el formulario manual permanece disponible.

**Consecuencia:** la función necesita el RPC de solo lectura `hito3_obtener_mi_cliente()` ya existente y lectura pública de `estilos_base`. Los nombres de los catálogos enumerados en el servidor se contrastan con las opciones del formulario mediante pruebas para evitar divergencias. El despliegue no demuestra por sí solo que la clave, la cuota, la facturación ni el tratamiento de datos del proyecto estén operativos o verificados.

**Privacidad:** el navegador envía a Supabase el texto o archivo seleccionado; la Edge Function reenvía a Gemini solo la entrada y los nombres de estilos necesarios, sin identidad ni credenciales. No se usa Files API ni se guardan los archivos en tablas o Storage. Las condiciones del proveedor dependen del servicio gratuito/de pago y de sus términos vigentes; revisar el aviso en la aplicación y `docs/hito3/asistente-ia.md` antes de habilitar para usuarios.

### Roles, perfiles y permisos

**Decisión:** las cuentas registradas reciben un perfil de cliente mediante trigger de Auth. El rol de barbería no se toma de metadatos modificables por el usuario: una persona administradora asocia el usuario Auth con una barbería. La aplicación obtiene el perfil propio por funciones RPC protegidas y falla de forma cerrada si detecta perfiles de cliente y barbería simultáneos o ninguno.

**Estado:** el cliente implementa los formularios y consultas previstas. Las migraciones se reportaron aplicadas; para una prueba se creó una cuenta de barbería separada y se vinculó administrativamente al registro existente, sin cambiar la cuenta cliente de Carlos. Otras cuentas de barbería requieren la misma asignación administrativa y verificación de rol único.

### Diseños y envíos remotos

**Decisión:** los diseños remotos se guardan y actualizan con precondición de versión, y solo recorren `Borrador → Personalizado → Finalizado`. Un diseño finalizado es inmutable. El envío exige diseño finalizado y se deduplica por diseño/barbería; la barbería solo puede responder una solicitud `Recibido` mediante RPC autorizada.

**Estado:** los formularios, consultas y llamadas RPC del cliente están implementados. Su validación depende de aplicar la migración y probar con cuentas de cliente/barbería asignadas. Los datos locales del taller siguen separados y no se importan automáticamente.

### Decisiones aún abiertas

**Privacidad y analítica:** se implementó en la aplicación un aviso con los seis apartados solicitados, consentimiento opcional de contacto y preferencia de Google Analytics controlada por consentimiento explícito. El consentimiento de contacto se almacena en `user_metadata` de Supabase Auth con fecha ISO y se puede retirar desde la cuenta. El bundle de producción contiene el ID GA4 configurado; la prueba en navegador no tenía consentimiento y confirmó que `gtag.js` no se cargó. La captura entregada muestra un usuario activo y dos eventos `user_engagement`, no los eventos personalizados del embudo. No se otorgó consentimiento ni se enviaron eventos desde esta verificación. La integración omite identificadores, correos y texto libre; revisar los términos de proveedores antes de reclutar participantes.

**Embudo:** se conserva el cupón para `ref=tiktok` y `ref=prueba` lo expone para la comprobación automática mediante un elemento visible con `data-cupon`, incluso antes de autenticarse. En un contexto desechable de producción, `?ref=tiktok` mostró `data-cupon="BIENVENIDA10"` y origen normalizado `tiktok`. La migración incremental 005 modela una fila por cuenta con origen normalizado, llegada, registro y la primera conversión solo tras la confirmación de pago con cupón. RLS limita la lectura a la propia fila y no hay escritura directa del cliente. Fechas históricas no disponibles permanecen nulas. El evento GA4 `referral_visit` no se envió porque no había consentimiento; la captura disponible solo muestra `user_engagement`. La rúbrica original y sus anexos no están presentes en el repositorio para cotejar la nomenclatura oficial; no afirmar cumplimiento literal de eventos/fechas hasta verificar la fuente.

**Publicación:** los dos sitios independientes están publicados en `https://corte-ideal.onrender.com` y `https://corte-ideal-pago.onrender.com`. En la revisión actual, ambos sitios, el módulo, la imagen OG, el manifest y `sw.js` respondieron HTTP 200 por HTTPS; la respuesta del módulo incluye el CORS del origen principal y la importación dinámica funcionó. El HTML contiene los metadatos OG del dominio público. La comparación de la clave pública compilada con la configuración local se realizó sin imprimir su valor; los estilos y las barberías cargaron. Auth conserva las URLs de producción y desarrollo y la confirmación obligatoria de correo fue verificada previamente. La función `asistente` aceptó el origen productivo en preflight 204 y rechazó un POST sin sesión con 401. El navegador no tenía sesión Auth, por lo que registro, Gemini autenticado, pago integrado y sincronización autenticada no se ejecutaron. No se leyeron claves secretas.

**Pruebas con participantes:** el protocolo versionado define tres tareas y conserva las plantillas en blanco. El 6 de diciembre se recibió un XLSX con cinco respuestas SUS y resultados de tareas; los puntajes se recalcularon, pero su procedencia y el consentimiento independiente no están confirmados. Hay una contradicción con el protocolo inicial, que indicaba que aún no se había reclutado a nadie. Por eso las cinco filas son provisionales y no se cuentan como evidencia oficial; no se infiere que sean reales ni simuladas. El análisis sin identificadores privados está en `docs/hito3/pruebas/resultados-sus-2026-12-06.md`. La rúbrica y anexos A/B no se localizaron en el repositorio ni en Descargas y no se afirma cotejo literal.

**Mejoras de claridad tras las respuestas registradas:** se añadió una guía breve para el envío remoto, se explicó la confirmación por correo antes del registro y se señalaron los campos necesarios para finalizar un diseño. El formulario ya validaba esas condiciones; estos cambios son indicaciones, no modificaciones de autenticación ni de reglas. La frase de P2 describe demora sin precisar una falla, y “completar el formulario” de P3–P5 no distingue el formulario del diseño del cuestionario. El código de la mejora es `eceb8b9`; el informe de resultados registra la interpretación y sus límites.
