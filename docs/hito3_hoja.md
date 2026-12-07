# Hito 3 — Corte Ideal

> Estado de esta hoja: conserva los resultados anteriores de pago, Gemini y sincronización; el 504 se reconcilió en el cliente, aunque no se confirmó la causa del retraso del gateway. La migración 005 se aplicó y verificó. En la revisión actual, ambos sitios Render, el CORS del módulo, Open Graph, la clave pública compilada y las consultas públicas del catálogo funcionaron. El shell de producción abrió offline en un contexto desechable. El asistente autenticado se verificó de nuevo en sus tres modalidades; otros flujos autenticados no se revalidaron en esta ronda.

## 1. Direcciones y acceso

| Recurso | Dirección/forma de acceso | Estado |
|---|---|---|
| Aplicación local | `npm run dev` para desarrollo; tras `npm run build`, `npm run preview -- --host 127.0.0.1 --port 4173 --strictPort` para preview. | Disponible localmente; no es una dirección pública. |
| Aplicación publicada | <https://corte-ideal.onrender.com>. | HTTP 200 por HTTPS; Open Graph apunta al dominio público. El navegador cargó los ocho estilos y tres barberías sin el 401 anterior. No había sesión Auth en la prueba actual. Ver [`publicacion-render.md`](./hito3/publicacion-render.md). |
| Publicación TikTok | <https://vt.tiktok.com/ZSs32jSea/>. | Enlace proporcionado por el responsable. La evidencia de publicación y las métricas limitadas disponibles están en [`red_social/campana-tiktok.md`](./hito3/red_social/campana-tiktok.md); no se inventan visitas ni conversiones. |
| Enlace de campaña | <https://corte-ideal.onrender.com/?ref=tiktok>. | Conserva la atribución `ref=tiktok` y el cupón BIENVENIDA10. La disponibilidad del cupón no equivale a una conversión atribuida. |
| Supabase | Variables locales `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`; no registrar sus valores en documentación. | El responsable informa que 001–004 están aplicadas y que el SELECT del pago devolvió una fila con `pago_correcto = true`. La migración 005 se aplicó; se comprobaron RLS, permisos, política propia, triggers de registro/pago y filas existentes, sin exponer datos personales. |
| Cuenta de usuario | Formularios de registro de cliente, inicio de sesión, recuperación y actualización de contraseña. El rol se deriva del perfil devuelto por RPC y no de metadatos de registro. | Se verificó la configuración remota de Auth, los mensajes accesibles y la migración 006. Las pruebas reales con una cuenta nueva requieren credenciales e inbox legítimos. Ver [`hito3/autenticacion-solicitudes-barberia.md`](./hito3/autenticacion-solicitudes-barberia.md). |
| Migración de roles y envíos | `docs/hito3/migraciones/001_roles_diseno_envios.sql`. | Según confirmación del responsable, se ejecutó manualmente y devolvió `Success. No rows returned`. No se volvió a ejecutar ni se verificó contra el proyecto remoto durante esta implementación. |
| Microfrontend de pago | <https://corte-ideal-pago.onrender.com>; JavaScript en <https://corte-ideal-pago.onrender.com/modulo-pago.js>. | HTTP 200 por HTTPS; CORS permite el origen principal y la importación real del elemento funciona. La demo pública aprobó/rechazó tarjetas ficticias y calculó el cupón; no se confirmó un pago integrado en Supabase durante esta ronda. |
| Asistente | Supabase Edge Function autenticada que usa Gemini para proponer campos desde texto, fotografía o audio. | Se probaron cinco solicitudes consecutivas por modalidad en la sesión cliente de producción; las 15 devolvieron HTTP 200. Ver §6 y `docs/hito3/asistente-ia.md`. |

No usar una dirección local como URL de entrega. Open Graph y CORS se verificaron en los dominios finales. Para probar flujos de cuenta y correo se requiere una sesión autorizada; la clave pública compilada ya coincide con la configuración local.

### Configuración remota de Supabase

1. Las migraciones 001, 002, 003 y 004 se reportaron como ejecutadas manualmente; no volver a ejecutarlas.
2. Auth usa `https://corte-ideal.onrender.com` como `Site URL`; las Redirect URLs incluyen producción y los puertos locales 4173, 5173 y 3000. Se verificó que la confirmación obligatoria de correo continúa habilitada. No se creó una cuenta de prueba.
3. La cuenta de prueba de barbería se reportó creada y vinculada al registro existente de El Patrón — Manta; no duplicar ese registro ni modificar la cuenta de Carlos. Para otras barberías, la asignación sigue siendo administrativa y debe conservar un único rol por cuenta.
4. El costo de USD 10.00 se usó como dato simulado de prueba, no como precio comercial confirmado. Para producción, acordar el precio antes de configurarlo; un costo `NULL` no permite el pago.

## 2. Vista × consulta

| Vista/flujo | Datos y operación observados | Función/tabla | Estado |
|---|---|---|---|
| Personalizar corte | Carga opciones de estilo y permite crear/editar un diseño local o guardado en la cuenta. | `obtenerEstilosBase()`; `estilos_base`; `guardarDiseño()` y almacenamiento local en `src/lib/diseños.ts`. | Implementado; el formulario conserva los datos al navegar y presenta solo **Guardar diseño** y **Finalizar diseño**. En modo local muestra `Borrador guardado en este dispositivo. Puedes continuar editándolo.`, `Diseño personalizado guardado en este dispositivo.` o `Diseño finalizado en este dispositivo. No está enviado a una barbería.` |
| Guardar/editar/finalizar diseño | **Guardar diseño** guarda el borrador y sincroniza cuando hay conexión; sin conexión conserva la operación en IndexedDB. **Finalizar diseño** sincroniza primero los cambios pendientes y confirma la transición `Borrador → Personalizado → Finalizado` antes de habilitar el envío. | `crearDisenoCorte()`, `actualizarDisenoCorte()`, `actualizarEstadoDisenoCorte()`; `clientes`, `disenos_corte`. | Código implementado con precondición `actualizado_en`; 001/002 se reportaron aplicadas. La validación en producción de esta corrección queda pendiente. |
| Mis diseños | Lista, abre detalle y permite editar diseños locales no finalizados. | `cargarDiseños()`, `guardarDiseños()`; `localStorage`. | Implementado localmente. |
| Mis diseños | Lista los diseños de la cuenta, estados y sincronización; permite editar los que no estén finalizados y consultar detalles. | `obtenerDisenosAutorizados()`, `obtenerDisenoConEstiloPorId()`; `disenos_corte` y relación `estilos_base`. | Implementado. El guardado confirmado se muestra como `Diseño guardado.`; una copia aún no confirmada como `Diseño guardado en este dispositivo. Pendiente de sincronización.` |
| Roles, perfil y autenticación | Cliente se crea por trigger de Auth; las cuentas de barbería se asignan administrativamente. La aplicación rechaza perfiles ambiguos. | `hito3_obtener_mi_cliente()`, `hito3_obtener_mi_barberia()`; `clientes`, `barberias`. | Cliente implementado; 001 se reportó aplicada. Asignación administrativa y pruebas autorizadas pendientes. |
| Barberías | Consulta el catálogo real de Supabase con acceso solo a sus columnas públicas; conserva también el catálogo local heredado. | `obtenerBarberiasDisponibles()`; `barberias`. | Implementado; en la verificación pública cargaron tres barberías reales. Los datos del catálogo local siguen siendo solo demostración. |
| Envío | Envía un diseño `Finalizado` confirmado a una barbería; RPC aplica propiedad, estado e idempotencia. La vista usa los textos **Enviar diseño a una barbería**, **Seleccionar barbería** y **Estado de tus envíos**. | `enviarDisenoABarberia()`, RPC `hito3_enviar_diseno_a_barberia()`, `obtenerEnviosCliente()`; `envios_diseno`. | El responsable reportó el envío de `Mi corte R7` tras aplicar 004; el resultado fue `Recibido`. El flujo local se presenta como **Envío de prueba** y aclara `Esta demostración usa solo datos de este dispositivo; no envía solicitudes a barberías reales.` |
| Panel de barbería | Consulta solicitudes asociadas a la barbería autenticada y permite aceptar/rechazar solo las recibidas. | `obtenerEnviosBarberia()`, RPC `hito3_responder_envio()`; `envios_diseno`, `disenos_corte`, `clientes`. | El responsable reportó aceptación de `Mi corte R7` desde la cuenta de prueba vinculada al perfil existente de la barbería. |
| Guardar/actualizar sin conexión | Guardar localmente un borrador de diseño del cliente; la operación pendiente se sincroniza al recuperar conexión y al iniciar sesión. | IndexedDB `corte-ideal-offline`, almacenes `disenos`, `borradores`, `operaciones`, `metadatos`; RPC `hito3_sincronizar_diseno()`. | Persistencia, sincronización y resolución de conflicto con diseños sintéticos se comprobaron anteriormente en una sesión cliente. En la verificación actual de producción, un contexto desechable abrió el shell y el catálogo cacheados sin red; no se probó sincronización con diseños de usuario porque no había sesión Auth. Ver §4 y `docs/hito3/sincronizacion-offline.md`. |
| Pago | Simular el pago solo para un envío aceptado, con costo mayor que cero y conexión; RPC calcula y confirma el resultado. | Microfrontend Lit `modulo-pago`; RPC `hito3_confirmar_pago_simulado()`. | El responsable reportó USD 9.00 confirmados sobre costo simulado USD 10.00 con BIENVENIDA10, SELECT con una fila correcta e idempotencia SQL con `ROLLBACK`. También reportó el rechazo sin modificar el pago: estado `Pendiente` y campos nulos. Replay HTTP no realizado; ver §5 y `docs/hito3/pago-simulado.md`. |
| Asistente | Ayuda para describir o personalizar un corte. | Gemini mediante Supabase Edge Function. | Verificado en producción con cinco solicitudes por cada una de las tres modalidades y con failover cubierto en pruebas automatizadas. Ver §6. |

El modelo anterior de citas descrito en la documentación histórica no pertenece al producto actual. Corte Ideal no gestiona citas, reservas, calendarios ni horarios.

## 3. Matriz rol × tabla × operación

Esta matriz distingue permisos documentados en el esquema y el estado actual. Una operación no indicada como permitida no debe suponerse habilitada. La configuración remota debe volver a verificarse antes de cualquier cambio de permisos.

| Rol/alcance | Tabla | SELECT | INSERT | UPDATE | DELETE |
|---|---|---|---|---|---|
| Público (`anon`) | `estilos_base` | Permitido por política pública. | No documentado. | No documentado. | No documentado. |
| Público (`anon`) | `barberias` | Permitido por política pública. | No documentado. | No documentado. | No documentado. |
| Cliente autenticado | `clientes` | Solo el perfil propio, según `usuario_id = auth.uid()`. | No documentado. | No documentado. | No documentado. |
| Cliente autenticado | `disenos_corte` | Diseños propios, limitados por RLS. | Diseños ligados a su propio perfil. | Solo la columna `estado_diseno` está contemplada en la política SQL de taller10; no equivale a permiso para editar las características. La operación actual compara el estado esperado. | No documentado. |
| Cliente autenticado | `envios_diseno` | No hay política documentada. | No hay política documentada. | No hay política documentada. | No documentado. |
| Barbería autenticada | `barberias` | No se documenta una política específica para su perfil autenticado; existe la lectura pública del catálogo. | No documentado. | No documentado. | No documentado. |
| Barbería autenticada | `envios_diseno` | No hay política implementada/documentada para ver envíos propios. | No documentado. | No documentado. | No documentado. |

La diferencia entre la matriz original de Hito 2 y la política posterior de actualización de estado se conserva para aclaración. La matriz de Hito 2 describe el esquema documentado antes de esta implementación. La matriz objetivo se incluye por separado; aunque el responsable informa que 001/002 se aplicaron, no se verificaron de forma independiente los grants/políticas remotos en este bloque.

### Matriz objetivo de Hito 3 (001/002 reportadas aplicadas; requiere verificación remota)

| Rol/alcance | Tabla | SELECT | INSERT | UPDATE | DELETE |
|---|---|---|---|---|---|
| Público (`anon`) | `estilos_base` | Catálogo público | No | No | No |
| Público (`anon`) | `barberias` | Solo `id_barberia`, `nombre`, `ubicacion`, `descripcion` | No | No | No |
| Cliente autenticado | `clientes` | Perfil propio por RPC/columnas limitadas; barberos solo ven clientes asociados a envíos autorizados | Trigger de Auth; no desde el cliente | No | No |
| Cliente autenticado | `disenos_corte` | Propios | Propios, estado inicial `Borrador` | Propios; solo columnas de diseño/estado y transiciones validadas | No |
| Cliente autenticado | `envios_diseno` | Sus envíos | Solo RPC `hito3_enviar_diseno_a_barberia()` | No | No |
| Barbería autenticada | `barberias` | RPC de su propio perfil; catálogo público sin `usuario_id` ni costo | No | No | No |
| Barbería autenticada | `clientes`, `disenos_corte` | Solo clientes/diseños relacionados con sus envíos | No | No | No |
| Barbería autenticada | `envios_diseno` | Envíos destinados a su perfil | No | Respuesta solo por RPC `hito3_responder_envio()` y solo desde `Recibido` | No |

La migración 003 no concede escritura directa sobre `envios_diseno`: la confirmación simulada del pago se solicita únicamente mediante `hito3_confirmar_pago_simulado()`, que valida identidad, rol cliente y propiedad. El responsable informa que 003 y la corrección 004 ya se aplicaron. La 004 corrige el SQLSTATE 42702 en las RPC de envío y respuesta de 001 sin cambiar permisos ni RLS.

Esta tabla expresa el diseño de `001_roles_diseno_envios.sql`; el responsable informó que la migración se ejecutó manualmente. No sustituye una inspección remota ni la validación con cuentas autorizadas.

## 4. La operación sin señal

### Declaración

La operación offline es **guardar o actualizar un diseño de corte del cliente sin conexión** para que pueda continuar personalizándolo si pierde temporalmente Internet. El cliente mantiene su edición en IndexedDB y muestra `Pendiente`; esto significa guardado local, no confirmación de Supabase.

### Implementación y regla

1. Los estilos públicos se conservan en Cache Storage (estrategia S13) y en IndexedDB con la hora de actualización disponible. Los diseños heredados de `localStorage` se copian idempotentemente al almacén de dispositivo y el origen no se elimina.
2. Los diseños, borradores y operaciones de cuenta se particionan por el UUID Auth propietario. Un perfil previamente validado permite recuperar y editar su copia local, pero no concede autorización remota. El servidor valida `auth.uid()` en cada sincronización.
3. La cola persiste UUID de operación, propietario, tipo, diseño, datos, versión esperada, fecha, intentos, estado y marcador de primer intento. La edición de una operación ya intentada no cambia su payload ni su clave idempotente.
4. La sincronización se inicia al recuperar conexión, al cargar el perfil cliente y desde la opción accesible de reintento. Antes de llamar RPC se valida el usuario contra Auth y se consulta el estado actual del diseño. Si ya está `Finalizado`, no se envía la actualización: el contenido coincidente se reconcilia como sincronizado; el distinto se conserva como conflicto. Además, la RPC recibe el UUID esperado del propietario y lo compara con `auth.uid()`. Los errores temporales tienen reintentos limitados y progresivos. La operación solo se retira de IndexedDB después de confirmar el resultado y guardar la respuesta local.
5. La regla de conflicto es compare-and-set: `002_sincronizacion_offline.sql` solo actualiza si el diseño sigue perteneciendo al cliente, no está finalizado y `actualizado_en` coincide con la versión leída. Según confirmación del responsable, 002 se ejecutó manualmente. Un conflicto conserva el diseño local, recupera la versión remota sin reemplazarlo y ofrece reaplicar explícitamente el trabajo local sobre la nueva versión. Esa acción crea una operación nueva; un diseño remoto `Finalizado` no se reabre.
6. La RPC registra el UUID y payload en la misma transacción que el cambio. Repetir una solicitud tras perder la respuesta devuelve el resultado solo si el payload coincide y la versión resultante no cambió posteriormente; de lo contrario, informa conflicto. Esto depende de aplicar la migración 002.
7. El Service Worker mantiene Cache First para estáticos, Network First para navegación y la caché del catálogo público. Excluye el recurso del módulo de pago, no intercepta ni guarda respuestas privadas y no borra IndexedDB al actualizarse.
8. No se encolan pagos, aceptación/rechazo de envíos ni cambios de estado sensibles. Finalizar requiere conexión y sincroniza primero las ediciones pendientes del diseño; pagar también requiere conexión. La interfaz valida Auth y RLS/RPC siguen siendo la autoridad para cualquier escritura remota.

### Estado y limitación

La capa local, los borradores por usuario, la persistencia de diseños y la cola están implementados. El cliente no presenta un cambio como guardado en Supabase antes de confirmación. Según confirmación del responsable, las migraciones 001 y 002 se ejecutaron manualmente y devolvieron `Success. No rows returned`; no se repitieron. El 6 de diciembre de 2026 se verificaron sincronizaciones reales con diseños sintéticos y la resolución explícita de un conflicto: tras un HTTP 504, la versión remota se recuperó bajo RLS, la copia local se conservó y, tras reaplicarla, una operación nueva obtuvo HTTP 200. La discrepancia de versión SQLSTATE `40001` consta en los registros, pero la demora de 125 segundos no pudo atribuirse de forma concluyente a bloqueos de PostgreSQL. La idempotencia de la RPC sigue sin repetición HTTP; la prueba con rollback descrita para pagos no es evidencia de idempotencia de sincronización.

No volver a ejecutar 001, 002 ni 003. Para un nuevo diagnóstico de solo lectura, `docs/hito3/migraciones/diagnostico_solo_lectura.sql` puede ejecutarse desde Supabase SQL Editor. La corrección de las RPC está en `docs/hito3/migraciones/004_corregir_ambiguedad_usuario_id.sql` y requiere aplicación manual. Los resultados locales, el `DataCloneError` corregido y las limitaciones de diagnóstico/capturas se registran en `docs/hito3/sincronizacion-offline.md`.

## 5. El contrato del módulo de pago

Este es el **contrato oficial del Hito 3** y coincide con la implementación integrada. La declaración histórica de S13 permanece sin cambios en [`Declaracion-Hito3.md`](./S13/Declaracion-Hito3.md) (ruta desde `docs/`: `S13/Declaracion-Hito3.md`); sus nombres/eventos anteriores no reemplazan este contrato.

### Elemento y carga

- Elemento web: `<modulo-pago>`.
- Framework: Lit con TypeScript.
- Aplicación independiente en `modulo-pago/`, con su propio `package.json` y compilación.
- La aplicación principal carga el módulo dinámicamente mediante un `<script type="module">`.
- Dirección pública del módulo: <https://corte-ideal-pago.onrender.com>; archivo ES: <https://corte-ideal-pago.onrender.com/modulo-pago.js>.
- La app usa `VITE_MODULO_PAGO_URL` para cargar el módulo desde su host independiente. El Blueprint y la respuesta publicada permiten CORS solo desde el origen de la app; la importación desde producción se verificó en navegador.

### Atributos

| Atributo | Tipo | Requisito |
|---|---|---|
| `monto` | `number` | Costo del servicio, mayor que cero. |
| `pedido` | `string` | Identificador del envío aceptado o servicio que se paga. |
| `cupon` | `string` | Opcional; `BIENVENIDA10` descuenta 10 %. |
| `elegible` | `boolean` | Opcional; permite rechazar el pedido. La aplicación principal solo monta el elemento para un envío elegible. |

### Eventos y `detail`

Los eventos serán `CustomEvent` con estos detalles públicos mínimos:

```ts
interface PagoCompletadoDetail {
  pedido: string;
  monto: number; // Total de la simulación después del descuento, en USD.
  moneda: 'USD';
  cupon: string | null;
  referencia: string; // UUID de simulación, no referencia de un cobro real.
}

interface PagoRechazadoDetail {
  pedido: string;
  motivo:
    | 'tarjeta_rechazada'
    | 'tarjeta_no_permitida'
    | 'servicio_no_elegible'
    | 'monto_invalido';
}
```

- `pago-completado`: se emite únicamente cuando la simulación aprueba el pago.
- `pago-rechazado`: se emite cuando la tarjeta de prueba se rechaza o el pedido no cumple las condiciones.
- No incluir números de tarjeta, vencimiento, código de seguridad ni datos equivalentes en eventos, mensajes de consola, analítica, logs o almacenamiento. Los datos se usan solo en memoria y los campos se limpian antes de esperar conexión o confirmar el resultado.
- `npm --prefix modulo-pago test` ejecuta la verificación aislada del contrato, cálculo del cupón, referencias UUID, elegibilidad, validación de conexión y limpieza de campos. No confirma datos en Supabase.

### Reglas del flujo

- Pago **exclusivamente simulado**; no aceptar ni procesar tarjetas reales.
- Tarjeta de prueba `4242 4242 4242 4242`: aprobada. Tarjeta de prueba `4000 0000 0000 0002`: rechazada. Usar ambas únicamente en el módulo de simulación.
- Cupón `BIENVENIDA10`: descuento del 10 % sobre el costo del servicio.
- Solo puede iniciarse pago online para un envío que ya esté `Aceptado` por la barbería y tenga costo mayor que cero.
- `Pagado` será un estado del pago, separado de los estados de envío `Recibido`, `Aceptado` y `Rechazado`. Solo el evento exitoso validado podrá producir el cambio a `Pagado`; no habrá selector ni botón para escogerlo manualmente.
- La migración 001 agrega costo de servicio nullable y estado de pago `Pendiente`/`Pagado`, y captura el costo cuando la barbería acepta. Según confirmación del responsable, 001–004 se ejecutaron manualmente; no se repiten. Tras corregir con 004 la ambigüedad SQLSTATE 42702, el responsable reportó envío, aceptación, pago simulado, un SELECT con una fila correcta, repetición idempotente SQL con `ROLLBACK` sin cambios y rechazo con pago aún pendiente y datos nulos. No se hizo replay HTTP. La simulación no es un cobro real.
- La aplicación principal nunca envía el monto del evento al RPC como importe autorizado: Supabase vuelve a comprobar usuario, rol, propiedad, estado, costo, cupón e idempotencia, y calcula el importe final. El módulo no emite ni persiste número, vencimiento o código de seguridad.

## 6. El asistente con IA

El apartado **Asistente con IA** del formulario permite solicitar una propuesta mediante texto libre, fotografía JPEG/PNG/WebP o un archivo de audio describiendo el corte. `supabase/functions/asistente/` valida la sesión contra Auth, exige un perfil cliente mediante la RPC de lectura `hito3_obtener_mi_cliente()`, consulta nombres de estilos reales en `estilos_base`, valida los archivos por tamaño, MIME y firma, y solicita salida JSON estructurada a Gemini Interactions. El modelo principal actual es `gemini-3.5-flash-lite` y el respaldo es `gemini-3.1-flash-lite`; ambos reciben la misma solicitud multimodal validada. El endpoint REST se interpreta desde `steps[].content[].text` cuando la interacción termina con `status: completed`; no se presupone el accesorio `output_text` de los SDK. La función valida cada campo contra el catálogo actual y las enumeraciones del formulario; un valor desconocido o respuesta inválida se rechaza.

La función solo genera sugerencias: no ejecuta escrituras de diseños ni carga medios a Files API, Storage o una tabla. La aplicación conserva el resultado temporal en memoria; los controles **Aplicar a los campos** y **Descartar** exigen decisión humana. Tras aplicar, los campos siguen editables y el borrador asistido no se persiste automáticamente en IndexedDB/sessionStorage; se guardará únicamente por los controles de guardado existentes. La modalidad asistida requiere conexión y una sesión de cliente validada. Si falla, la edición/guardado manual queda disponible.

La petición a Interactions API usa `store: false` y medios inline. Esto evita pedir estado conversacional almacenado, pero no garantiza retención cero ni sustituye los términos del proveedor. Google mantiene `generateContent` como alternativa soportada pero legacy; se conserva Interactions, su interfaz recomendada. El aviso visible en la aplicación identifica texto, fotografía/audio y nombres de estilos transmitidos, la finalidad, las precauciones y la diferencia entre niveles gratuito y de pago documentada por Google. No enviar información sensible; verificar nivel y términos antes de producción.

La función está desplegada con `verify_jwt`. El 6 de diciembre de 2026 se probaron cinco solicitudes reales por modalidad tras el despliegue del modelo nuevo: texto, PNG sintético y WAV sintético; las 15 respondieron HTTP 200 usando el modelo principal. Se aplicó, editó y guardó explícitamente una propuesta textual sintética; imagen y audio se revisaron sin guardar. Las pruebas automatizadas ejercitan el respaldo por fallos transitorios y cuota, pero no hubo una activación del modelo alternativo en producción. Las latencias y la evidencia están en [`asistente-ia.md`](./hito3/asistente-ia.md). No se leyeron ni modificaron secretos y no se activó facturación.

## 7. El embudo

El flujo de producto que se desea medir es:

1. Visita a la aplicación publicada.
2. Inicio y guardado de un diseño.
3. Edición y finalización.
4. Envío a una barbería.
5. Aceptación o rechazo.
6. Inicio de pago simulado elegible y resultado.

`BIENVENIDA10` se conserva para `ref=tiktok`; `ref=prueba` ofrece el mismo cupón y muestra `data-cupon="BIENVENIDA10"` en un elemento visible incluso sin sesión, para la comprobación automática. La migración 005 registra una fila por cuenta con origen normalizado, fecha de llegada disponible, fecha real de registro y primera conversión únicamente tras un pago `Pagado` confirmado con cupón. RLS permite consultar solo la fila propia y deniega escrituras directas a los roles cliente/anónimo. GA4 sigue opcional: el script externo no se carga hasta tener un ID válido y consentimiento explícito. No inferir las fechas históricas que no se almacenaron. La fuente original de la rúbrica y sus nombres exactos de eventos/fechas no están en el repositorio: cotejar antes de afirmar cumplimiento literal. No registrar cuentas, identificadores ni resultados de participantes inexistentes.

### Publicación y atribución observables

El video publicado, la aplicación, la campaña y el módulo tienen estos enlaces:
<https://vt.tiktok.com/ZSs32jSea/>, <https://corte-ideal.onrender.com/>,
<https://corte-ideal.onrender.com/?ref=tiktok> y
<https://corte-ideal-pago.onrender.com/>. La captura recortada
[`red_social/tiktok-publicacion.png`](./hito3/red_social/tiktok-publicacion.png)
muestra la miniatura del video; la captura original compartida mostraba 0
reproducciones al momento de captura y 1 “Me gusta” del perfil, no atribuible
al video. No se recibió un panel de estadísticas de TikTok que confirme visitas,
clics, registros o conversiones.

Las capturas de Google Analytics muestran dos usuarios activos y eventos
agregados, incluidos dos `referral_visit`, dos `design_saved`, un
`design_finalized`, un `submission_created` y un `submission_decision`. El
nombre del evento de pago aparece truncado. Esos conteos no muestran el origen
de cada evento y no separan pruebas técnicas del tráfico orgánico; no se
presentan como métricas reales de la publicación. El flujo `QA Funnel TikTok`
es una prueba técnica con pago simulado, no una conversión comercial de TikTok.
El detalle y las capturas permitidas están en
[`red_social/campana-tiktok.md`](./hito3/red_social/campana-tiktok.md).

## 8. Recuadro de cumplimiento

| Criterio | Estado a la fecha de esta preparación |
|---|---|
| Producto terminado, conservando el trabajo previo | Parcial: Auth, perfiles/roles, diseños y envíos remotos se implementaron; 001/002 se reportaron aplicadas. Faltan pruebas reales de extremo a extremo. Persisten los flujos locales heredados. |
| Publicación HTTPS, Open Graph, privacidad y confirmación de correo | Parcial: sitios, imagen, Open Graph, CORS y catálogo público verificados por HTTPS. Auth y confirmación obligatoria se verificaron previamente; el flujo de registro y entrega de correo no se ejecutó en esta ronda por falta de sesión autorizada. |
| Pruebas con cinco usuarios fuera del curso | Pendiente de autenticación: el XLSX contiene cinco respuestas P1–P5 y sus cálculos se verificaron. El archivo declara consentimiento y no pertenencia al curso, pero la autenticidad y el consentimiento independiente no se pudieron comprobar; además, contradice el protocolo previo. Los datos se excluyen de la evidencia oficial hasta resolverlo. Ver [`pruebas/resultados-sus-2026-12-06.md`](./hito3/pruebas/resultados-sus-2026-12-06.md). |
| Cupón, tabla de embudo y analítica externa | Parcial: `ref=tiktok` conserva BIENVENIDA10 y la instrumentación está implementada. Las capturas disponibles son agregadas y no prueban visitas ni conversiones atribuibles a la publicación; el evento del envío `QA Funnel TikTok` pertenece a pruebas técnicas. La rúbrica original no se localizó para cotejar nombres exactos. |
| Operación offline con IndexedDB, sync y conflictos | Parcial: migración localStorage→IndexedDB, sincronización y resolución de conflicto con diseños sintéticos se documentaron previamente. En producción se comprobó el shell/catálogo offline en contexto aislado; no se probó la cola autenticada durante esta ronda. Ver §4 y `docs/hito3/sincronizacion-offline.md`. |
| Microfrontend de pago independiente en Lit | Parcial: Lit/TypeScript, build, URL pública, CORS e importación desde la app comprobados. La demo aislada aprobó/rechazó pagos ficticios; no se confirmó un pago integrado en Supabase en esta ronda. Contrato oficial en §5. |
| Aplicación instalable | Evidencia visual disponible en computadora y Android. Las capturas de escritorio muestran el diálogo de instalación y la ventana instalada; las de Android muestran la opción de instalar y el icono Corte Ideal en la pantalla de inicio. Ver `capturas/pwa-instalada.png`, `capturas/pwa-instalada-parte-2.png`, `capturas/pwa-android-instalacion.png` y `capturas/pwa-android-icono.png`. |
| Gemini mediante Edge Function | Verificado: 15/15 respuestas HTTP 200 reales en producción (cinco por modalidad); failover probado automáticamente, pero no activado en vivo. |
| Decisiones técnicas | Parcial: decisiones de preparación en [`decisiones.md`](./decisiones.md); las que dependen de implementación/usuarios quedan pendientes. |
| Navegación por teclado y lector de pantalla | Parcial: hay semántica y soporte de foco; se conserva la auditoría previa y las capturas móviles 390 × 844 al 100 % y 390 × 1280 al 200 %. Las imágenes son evidencia visual, no una prueba nueva de lector de pantalla. |
| Auditoría automatizada inicial de accesibilidad | Realizada antes de las correcciones: cero violaciones, 41 reglas aprobadas y una comprobación de contraste incompleta. Ver [`accesibilidad/INFORME-ANTES.md`](./hito3/accesibilidad/INFORME-ANTES.md). |
| Adaptación visual y mejoras de usabilidad | Se aclararon los campos obligatorios para finalizar, la confirmación de correo en el registro y la secuencia de envío. Se documentan con las frases originales, sus límites y el commit `eceb8b9` en el informe SUS. La autenticidad de las respuestas sigue pendiente. |

### Referencias heredadas

- Contrato de datos, vistas y matriz original de Hito 2: [`hito2_hoja.md`](./hito2_hoja.md).
- Esquema base del Hito 3: [`hito3/esquema.sql`](./hito3/esquema.sql), derivado del esquema Hito 2. 001–004 se reportaron ejecutadas manualmente; no volver a ejecutarlas. La nueva migración 005 está en [`hito3/migraciones/005_analitica_conversion_cupon.sql`](./hito3/migraciones/005_analitica_conversion_cupon.sql).
- Decisiones anteriores y nuevas: [`decisiones.md`](./decisiones.md).
- Evidencia histórica S13, sin alteraciones: [`S13/`](./S13/).
