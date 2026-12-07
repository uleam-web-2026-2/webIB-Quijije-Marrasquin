# Persistencia y sincronización sin conexión

## Alcance

La operación offline implementada es guardar o actualizar un diseño de corte propio de una cuenta cliente previamente validada. Guardar en IndexedDB no representa una escritura confirmada en Supabase. Pagos, aceptación/rechazo de envíos y finalización de diseños requieren conexión.

## IndexedDB

Base versionada: `corte-ideal-offline`, versión 2. La actualización a v2 conserva los almacenes y registros; normaliza el marcador `intentada` de operaciones anteriores. Se abre desde `src/lib/offlineDb.ts`.

| Almacén | Clave / índices | Datos |
|---|---|---|
| `disenos` | Clave `clave`; índices `propietarioId`, `ambito`, `idDiseno` | Diseños de dispositivo migrados desde `localStorage` (`dispositivo:<id>`) y diseños remotos particionados por cuenta (`usuario:<userId>:<id>`), copia y estado de sincronización. |
| `borradores` | Clave `<userId>:<idDiseno|nuevo>`; índices `propietarioId`, `idDiseno` | Contenido actual del formulario, asociado a la cuenta y al diseño. |
| `operaciones` | Clave `idOperacion`; índices `propietarioId`, `idDiseno`, `estado`, `creadaEn` | Tipo crear/actualizar, diseño, datos mínimos, versión esperada, fecha, número de intentos, estado y marcador de primer intento. |
| `metadatos` | Clave `clave`; índice `propietarioId` | Perfil local previamente validado, catálogo público/fecha de actualización y candado temporal de sincronización. |

No se almacenan contraseñas, tokens Auth en una capa propia, claves privadas ni datos de tarjeta. IndexedDB no está cifrada por esta aplicación; el aislamiento por usuario protege la selección y uso desde la interfaz, no frente a otra persona con acceso al mismo perfil del navegador ni frente a código malicioso del mismo origen.

### Migración de diseños locales

`verificarMigracionDisenosLocales()` copia los diseños existentes en `localStorage` a `disenos` con ámbito de dispositivo. Comprueba que cada identificador y contenido pueda leerse de vuelta. La migración es idempotente y nunca borra ni modifica el origen de `localStorage`.

La verificación compara los campos del diseño, no la serialización JSON completa; el orden de las propiedades no cambia el resultado. Esto evita avisos falsos sin limpiar ni sobrescribir datos locales.

## Guardado y finalización autenticados

Para una cuenta cliente autenticada, el formulario muestra solo **Guardar diseño** y **Finalizar diseño**. El botón independiente **Guardar en Supabase** se eliminó porque repetía el mismo guardado y podía intentar modificar un diseño ya finalizado.

- **Guardar diseño** crea o actualiza el borrador cuando hay conexión. Sin conexión, conserva el diseño y la operación en IndexedDB, y muestra `Diseño guardado en este dispositivo. Pendiente de sincronización.` La operación se sincroniza automáticamente al recuperar Internet.
- **Finalizar diseño** requiere conexión. Antes de finalizar, sincroniza cualquier cambio pendiente del mismo diseño y vuelve a leer su versión vigente. Si quedan errores o conflictos, no finaliza y conserva la copia local. Después de guardar los campos y confirmar la transición remota a `Finalizado`, muestra `Diseño finalizado y listo para enviar.` y el diseño queda disponible para el envío.
- Una operación offline consulta primero el estado actual del diseño. Si ya está finalizado, no envía una actualización: cuando los campos coinciden se reconcilia como sincronizada; si difieren, conserva la operación como conflicto para no perder la copia local. La RPC existente mantiene además sus validaciones de propietario, estado y versión para cubrir cambios concurrentes.

Supabase exige que cada fila nueva empiece como `Borrador`. Al finalizar, la aplicación crea el borrador si hace falta, guarda sus campos como `Personalizado` y aplica la transición optimista `Personalizado → Finalizado`, comprobando la versión recibida en cada paso. La aplicación genera el UUID antes de insertar, por lo que, si se pierde una respuesta, puede volver a cargar la fila por ese identificador y conservar el estado real; si Supabase no puede confirmarlo, no muestra éxito. Los diseños locales antiguos tienen identificadores distintos; solo se asocian a un remoto cuando hay una coincidencia única por nombre y campos. Si la asociación es ambigua, se solicita seleccionar el diseño remoto en vez de adivinar o duplicarlo.

El selector de envío remoto solo incluye diseños `Finalizado` leídos desde Supabase. La demostración local se mantiene separada y nunca representa un envío remoto ni genera una operación pendiente de Supabase.

## Cola

`encolarOperacionOffline()` escribe de forma transaccional el diseño optimista y su operación. Los registros privados incluyen siempre `propietarioId`; las lecturas, reintentos y borrados reciben el ID del usuario y no enumeran datos de otras cuentas.

El primer intento a la RPC se marca antes de la solicitud. Desde ese momento, el identificador y payload de la operación no se reutilizan para datos distintos, incluso si el servidor confirmó la transacción y el navegador perdió la respuesta. El cliente conserva la operación hasta obtener una fila válida y guardarla en IndexedDB.

Mensajes y estados visibles actuales:

- **Diseño guardado.**: una respuesta remota confirmó el guardado.
- **Diseño guardado en este dispositivo. Pendiente de sincronización.**: solo IndexedDB; aún no hay confirmación remota.
- **Diseño finalizado y listo para enviar.**: el estado `Finalizado` fue confirmado mediante respuesta remota o lectura posterior.
- **Guardado**: estado de la fila en Mis diseños cuando no tiene una operación pendiente.
- **Error de sincronización:** error permanente o reintentos temporales agotados; se informa y se ofrece reintento.
- **Conflicto:** la precondición de versión ya no se cumple; se conserva la copia local y se muestra la versión remota.

Hay sincronización al recuperar la conexión, al cargar el perfil cliente y mediante el control manual. Se serializa por usuario con un candado IndexedDB, se verifica `supabase.auth.getUser()` antes de operar y se comprueba el UUID esperado también en la RPC. Los errores temporales se reintentan con demora exponencial limitada a cinco intentos.

## Conflictos e idempotencia remota

`actualizarDisenoCorte()` ya aplica una precondición online con `actualizado_en` y estado. La sincronización offline requiere la función `hito3_sincronizar_diseno()` propuesta en `migraciones/002_sincronizacion_offline.sql`, después de la migración base 001.

La RPC propuesta es `SECURITY INVOKER`: las escrituras sobre diseños siguen sujetas a las políticas RLS aplicadas por la migración 001. La tabla de idempotencia tiene políticas y permisos por usuario; su acceso se restringe al propietario autenticado. La RPC compara propietario, estado editable y versión en una transacción. Registra el UUID y payload de la operación junto con el cambio. Al repetir un UUID con payload idéntico, devuelve el resultado solo si su versión no cambió posteriormente; si cambió, responde conflicto. No se hace merge automático ni “última escritura gana”. Al reaplicar explícitamente un conflicto sobre una versión remota editable, el reemplazo local se persiste en la misma transacción de IndexedDB y el conflicto anterior queda como resuelto en el historial; una versión Finalizada no puede reabrirse.

**Estado de despliegue:** según confirmación del responsable, las migraciones 001 y 002 se ejecutaron manualmente y devolvieron `Success. No rows returned`. No se repitieron.

**Prueba real de sincronización (6 de diciembre de 2026):** con una sesión cliente autorizada se guardó `QA Offline Sync 2026-12-06` sin conexión. La interfaz indicó que el diseño estaba local y pendiente; al recuperar Internet, otra pestaña confirmó `1 operación(es) confirmada(s) por Supabase`, la fila apareció como `Sincronizado con Supabase` y desapareció de la cola local. No se modificaron diseños preexistentes.

**Prueba real de conflicto y recuperación (6 de diciembre de 2026):** en `QA Conflict 2026-12-06`, una copia local conservaba una versión anterior a la remota. Los registros de PostgreSQL disponibles mostraban el rechazo por discrepancia de versión (`40001`, “El diseño cambió desde que se guardó localmente”); en el navegador, el POST a `hito3_sincronizar_diseno` terminó en HTTP 504 (`upstream request timeout`) después de 125 segundos. La lectura posterior del diseño con las consultas RLS existentes respondió HTTP 200 y recuperó la versión remota. La cola pasó a `Conflicto`, conservó la copia local y mostró la acción para reaplicarla deliberadamente. La causa de la demora de 125 segundos no se pudo atribuir a un bloqueo de PostgreSQL: la consulta de actividad no estuvo disponible y no hay evidencia concluyente de deadlock.

Al reaplicar, se detectó además un `DataCloneError` de IndexedDB: el objeto `datos` reactivo de Svelte no era clonable. Se corrigió copiando sus campos a un objeto simple antes de encolarlo. Tras recargar la compilación, la resolución creó una operación nueva sobre la versión remota, dejó la anterior en el historial como `resuelto` y la RPC respondió HTTP 200. La interfaz confirmó `1 operación(es) confirmada(s) por Supabase`; el diseño volvió a mostrarse sincronizado y la copia local resuelta quedó en el historial. No se modificaron las políticas RLS ni las migraciones.

**Prueba offline adicional:** con la conexión del navegador desactivada se guardó el diseño sintético `QA Offline Pending 2026-12-06`. La interfaz lo mostró en la cola local como pendiente y aclaró que Supabase aún no lo había confirmado. Al restablecer la conexión, Supabase confirmó una operación y la fila quedó `Sincronizado con Supabase`.

**Revalidación de producción (6 de diciembre de 2026):** en la aplicación
publicada, `QA Offline Prod 2026-12-06 12-10` quedó en la cola como
`Pendiente de sincronización` mientras el navegador estaba desconectado. Al
restablecer la conexión, la interfaz informó `1 operación(es) confirmada(s) por
Supabase`, la fila pasó a `Sincronizado con Supabase` y la cola quedó vacía.
El diseño y sus campos son sintéticos; no se modificaron diseños existentes.

**Verificación E2E de guardado, finalización y envío en producción (6 de diciembre de 2026):** con una cuenta cliente sintética auto-confirmada desde el panel administrativo de Supabase (sin envío de correo), se guardó `QA Persistencia 65debe9 20261207`. La primera escritura creó el estado `Borrador`; un segundo guardado confirmó `Personalizado`; **Finalizar diseño** lo dejó `Finalizado` y sincronizado con Supabase. El catálogo remoto mostró las tres barberías registradas. El diseño se envió a Estilo Urbano y la aplicación mostró `Recibido`, con respuesta y pago aún pendientes. Después de recargar, la sesión cliente se restauró, el diseño seguía `Finalizado` en la lista remota y el envío seguía `Recibido`. La cola offline estaba vacía y no apareció la advertencia de migración. El diseño y el envío sintéticos se dejaron en producción para trazabilidad; no se modificaron ni eliminaron registros preexistentes y no se afirma que la barbería haya aceptado la solicitud.

## Service Worker y catálogo

Se conserva `public/sw.js`: Cache First para `/assets/`, Network First para navegación y caché específica del catálogo público de estilos. Solo se cachea la respuesta pública que coincide con la ruta/consulta de estilos; Auth, diseños, envíos y otras respuestas privadas no entran en Cache Storage. La activación limpia versiones antiguas de Cache Storage, no IndexedDB.

Los estilos y la fecha se conservan también en IndexedDB para el modo offline. Los diseños privados se guardan en la partición IndexedDB del usuario, no en el Service Worker.

## Diagnóstico y pruebas

Antes de ejecutar migraciones, ejecutar desde Supabase SQL Editor:

1. `docs/hito3/migraciones/diagnostico_solo_lectura.sql` — consultas de solo lectura y conteos agregados sin valores de negocio.
2. No volver a ejecutar 001 ni 002 según la confirmación recibida. Revisar el preflight de cada migración pendiente antes de aplicarla. Ninguna modificación remota se ejecuta desde la aplicación ni como parte de esta implementación.

| Comprobación | Resultado |
|---|---|
| `npm run check` | Aprobado: 0 errores y 0 advertencias. |
| `npm run build` | Aprobado: compilación de producción generada correctamente. |
| Apertura offline con la compilación de producción en `4173` | Comprobado en navegador automatizado después de una visita online; el Service Worker controló la página y el shell abrió tras recarga offline. |
| Persistencia de IndexedDB y caché de ocho estilos | Comprobado: actualización de la DB local v1→v2 sin perder el catálogo; versión 2 con los cuatro almacenes indicados, ocho estilos y metadato `actualizadoEn`. La resolución del conflicto inicialmente expuso un `DataCloneError`; después de copiar a un objeto simple los datos reactivos antes de persistirlos, la operación se guardó y sincronizó correctamente. |
| Estado visual sin conexión | Comprobado: la aplicación mostró el aviso offline y la fecha del catálogo almacenado. En esta automatización `navigator.onLine` continuó `true` pese a que las solicitudes de red fallaron; el estado se actualizó a partir del resultado real de las solicitudes. |
| Exclusión de respuestas privadas en Cache Storage | Comprobado en las cachés del Service Worker: no se encontraron rutas de Auth, diseños ni envíos. |
| Recuperación de conexión | Comprobada al devolver la conectividad del navegador y recargar: la página y el catálogo volvieron a cargar en producción. |
| Migración de diseños locales heredados | Comprobada de nuevo en preview aislado (`4175`) con un único diseño sintético: se leyó de vuelta idéntico desde IndexedDB, permaneció en `localStorage` y no apareció el aviso de migración. Tras recargar con el navegador offline, la aplicación abrió desde Service Worker y el diseño siguió visible. Se eliminaron solo el registro y la clave sintéticos de esta prueba. No prueba sincronización con Supabase. |
| Encolado offline | Comprobado en sesión cliente autenticada con un diseño sintético: quedó en IndexedDB y la interfaz indicó que aún no estaba confirmado por Supabase. |
| Sincronización real con Supabase | Comprobada para `QA Offline Sync 2026-12-06` y `QA Offline Pending 2026-12-06`: las interfaces mostraron primero la copia local pendiente y, tras recuperar conexión, Supabase confirmó una operación y las filas quedaron sincronizadas. |
| Guardado, finalización y envío autenticados en producción | Comprobados en `65debe9`: estados `Borrador → Personalizado → Finalizado`, envío a Estilo Urbano con estado `Recibido` y persistencia de ambos tras recargar. |
| Migración localStorage → IndexedDB y advertencia de almacenamiento | Comprobada previamente en preview aislado con un diseño sintético; tras recargar la app autenticada no se observaron alertas de IndexedDB, `DataCloneError` ni migración. La migración no se repitió sobre diseños personales. |
| Conflicto simultáneo y resolución | Comprobado con `QA Conflict 2026-12-06`: el cliente reconcilió el 504 con la lectura remota bajo RLS, mostró el conflicto y preservó la copia local. Tras reaplicarla explícitamente, la RPC devolvió 200, Supabase confirmó una operación y la copia anterior quedó en el historial como resuelta. El primer intento de resolución reveló y permitió corregir el `DataCloneError` de Svelte/IndexedDB. |
| Causa del retraso HTTP 504 | La discrepancia de versión está confirmada por SQLSTATE `40001` en los registros. No fue posible consultar actividad de PostgreSQL para demostrar o descartar un bloqueo como causa de los 125 segundos; el origen exacto del timeout del gateway sigue sin confirmar. |

Las vistas de cola pendiente, confirmación y conflicto resuelto se observaron en el navegador, pero no se pudieron guardar como archivos legibles del repositorio con las herramientas disponibles; no se conservan capturas vacías. Para completar el registro visual faltan `capturas/sincronizacion-offline-pendiente.png`, `capturas/sincronizacion-offline-confirmada.png`, `capturas/sincronizacion-conflicto-detectado.png` y `capturas/sincronizacion-conflicto-resuelto.png`. La captura de la transición visual a `Conflicto` también queda pendiente. No se inventan capturas ni se incorporan datos personales. Aunque 001/002 se reportaron aplicadas, no se volvieron a ejecutar.

### Verificación de PWA en producción

En un contexto de navegador desechable y sin sesión se abrió primero
`https://corte-ideal.onrender.com`, se comprobó que el Service Worker quedó
activo/controlador y se deshabilitó la red del contexto. Una solicitud de red
de prueba falló; al recargar, el shell y el catálogo cacheados siguieron
visibles. El contexto se cerró al terminar. Esta comprobación valida la carga
offline de recursos públicos; no encoló ni sincronizó diseños de usuario y no
sustituye una prueba autenticada de IndexedDB, conflictos o RPC en producción.
La instalación mediante el prompt del navegador tampoco se ejecutó.
