# Hito 3 — Corte Ideal

> Estado de esta hoja: documentación actualizada durante la implementación del módulo de pago. Las direcciones públicas y las funcionalidades que requieren despliegue o pruebas reales siguen marcadas como pendientes.

## 1. Direcciones y acceso

| Recurso | Dirección/forma de acceso | Estado |
|---|---|---|
| Aplicación local | `npm run dev` para desarrollo; tras `npm run build`, `npm run preview -- --host 127.0.0.1 --port 4173 --strictPort` para preview. | Disponible localmente; no es una dirección pública. |
| Aplicación publicada | Dirección HTTPS, dominio y proceso de despliegue. | Pendiente; no hay una URL pública ni configuración de hosting documentada. |
| Supabase | Variables locales `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`; no registrar sus valores en documentación. | El servicio Auth respondió y una RPC anónima fue rechazada por permisos. Según confirmación del responsable, 001/002/003 se ejecutaron manualmente; 004 correctiva está pendiente. No se imprimieron credenciales. |
| Cuenta de usuario | Formularios de registro de cliente, inicio de sesión, recuperación y actualización de contraseña. El rol se deriva del perfil devuelto por RPC y no de metadatos de registro. | Implementado en el cliente; 001/002 se reportaron aplicadas. Confirmación por correo, redirecciones permitidas, plantilla de Auth y pruebas con cuentas reales requieren configuración/validación manual. No se publican cuentas ni identificadores. |
| Migración de roles y envíos | `docs/hito3/migraciones/001_roles_diseno_envios.sql`. | Según confirmación del responsable, se ejecutó manualmente y devolvió `Success. No rows returned`. No se volvió a ejecutar ni se verificó contra el proyecto remoto durante esta implementación. |
| Microfrontend de pago | Aplicación independiente en `modulo-pago/`, cargada dinámicamente por la aplicación principal. | Implementado; contrato aislado probado automáticamente. URL pública, CORS de producción, migración 004 y pruebas remotas autorizadas pendientes. |
| Asistente | Futuro endpoint de Supabase Edge Function que utilizará Gemini. | Pendiente; no existe función ni endpoint. |

No usar una dirección local como URL de entrega. Antes de publicar, definir el dominio, configurar HTTPS, confirmar correo y preparar política de privacidad y metadatos Open Graph.

### Acciones manuales de Supabase pendientes

1. Las migraciones 001, 002 y 003 se reportaron como ejecutadas manualmente en Supabase; no volver a ejecutarlas. Revisar y ejecutar únicamente `docs/hito3/migraciones/004_corregir_ambiguedad_usuario_id.sql` desde SQL Editor. No ejecutar SQL automáticamente desde el cliente.
2. En Auth, habilitar confirmación de correo y agregar las URLs locales/de producción que correspondan a los redirect URLs permitidos; verificar las plantillas de confirmación y recuperación.
3. Para una cuenta de barbería, crear/confirmar la cuenta Auth y asociarla administrativamente a una fila real de `barberias`. Como el trigger crea primero el perfil cliente, desvincular ese `usuario_id` con `UPDATE clientes SET usuario_id = NULL` (sin eliminar filas) antes de asignar el usuario a la barbería. Verificar que ambas asignaciones afecten exactamente una fila y que la cuenta tenga un único rol.
4. Configurar un costo real únicamente tras confirmarlo con el negocio; no se asigna un importe ficticio. Si queda `NULL`, el envío no será elegible para pago.

## 2. Vista × consulta

| Vista/flujo | Datos y operación observados | Función/tabla | Estado |
|---|---|---|---|
| Personalizar corte | Carga opciones de estilo y permite crear/editar un diseño local. | `obtenerEstilosBase()`; `estilos_base`; `guardarDiseño()` y almacenamiento local en `src/lib/diseños.ts`. | Implementado; el formulario se conserva. |
| Guardar/editar/finalizar diseño remoto | Crea borradores, actualiza características con precondición `actualizado_en` y permite únicamente las transiciones previstas por la máquina de estados. | `crearDisenoCorte()`, `actualizarDisenoCorte()`, `actualizarEstadoDisenoCorte()`; `clientes`, `disenos_corte`. | Código implementado; 001/002 se reportaron aplicadas. Validación con cuentas reales pendiente. |
| Mis diseños | Lista, abre detalle y permite editar diseños locales no finalizados. | `cargarDiseños()`, `guardarDiseños()`; `localStorage`. | Implementado localmente. |
| Diseños de Supabase | Lista diseños visibles según RLS, filtra por estado y permite consultar detalle relacionado. | `obtenerDisenosAutorizados()`, `obtenerDisenoConEstiloPorId()`; `disenos_corte` y relación `estilos_base`. | Implementado para una sesión autenticada. |
| Roles, perfil y autenticación | Cliente se crea por trigger de Auth; las cuentas de barbería se asignan administrativamente. La aplicación rechaza perfiles ambiguos. | `hito3_obtener_mi_cliente()`, `hito3_obtener_mi_barberia()`; `clientes`, `barberias`. | Cliente implementado; 001 se reportó aplicada. Asignación administrativa y pruebas autorizadas pendientes. |
| Barberías | Consulta el catálogo real de Supabase con acceso solo a sus columnas públicas; conserva también el catálogo local heredado. | `obtenerBarberiasDisponibles()`; `barberias`. | Implementado; el catálogo respondió desde el preview. Los datos locales siguen siendo solo demostración. |
| Envío | Envía un diseño remoto Finalizado a una barbería; RPC aplica propiedad, estado e idempotencia. Muestra los estados remotos del cliente. | `enviarDisenoABarberia()`, RPC `hito3_enviar_diseno_a_barberia()`, `obtenerEnviosCliente()`; `envios_diseno`. | Código implementado; 001/002 se reportaron aplicadas. Prueba manual con roles reales pendiente. El envío local heredado continúa almacenándose solo en el navegador. |
| Panel de barbería | Consulta solicitudes asociadas a la barbería autenticada y permite aceptar/rechazar solo las recibidas. | `obtenerEnviosBarberia()`, RPC `hito3_responder_envio()`; `envios_diseno`, `disenos_corte`, `clientes`. | Código implementado; 001/002 se reportaron aplicadas. Perfil administrativo único y prueba real pendientes. La demostración local previa se conserva separada. |
| Guardar/actualizar sin conexión | Guardar localmente un borrador de diseño del cliente; la operación pendiente se sincroniza al recuperar conexión y al iniciar sesión. | IndexedDB `corte-ideal-offline`, almacenes `disenos`, `borradores`, `operaciones`, `metadatos`; RPC `hito3_sincronizar_diseno()`. | Persistencia local y cola implementadas. Según confirmación del responsable, 001/002 se ejecutaron manualmente; las pruebas remotas y de concurrencia siguen pendientes. Ver §4 y `docs/hito3/sincronizacion-offline.md`. |
| Pago | Simular el pago solo para un envío aceptado, con costo mayor que cero y conexión; RPC calcula y confirma el resultado. | Microfrontend Lit `modulo-pago`; RPC `hito3_confirmar_pago_simulado()`. | Módulo e integración implementados; 003 se reportó aplicada. Migración correctiva 004, validación remota y URL pública pendientes. Ver §5 y `docs/hito3/pago-simulado.md`. |
| Asistente | Ayuda para describir o personalizar un corte. | Gemini a través de Supabase Edge Function. | Pendiente. Ver §6. |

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

La migración 003 no concede escritura directa sobre `envios_diseno`: la confirmación simulada del pago se solicita únicamente mediante `hito3_confirmar_pago_simulado()`, que valida identidad, rol cliente y propiedad. El responsable informa que 003 ya se aplicó. La migración 004 corrige el SQLSTATE 42702 en las RPC de envío y respuesta de 001 sin cambiar permisos ni RLS; queda pendiente de aplicación manual.

Esta tabla expresa el diseño de `001_roles_diseno_envios.sql`; el responsable informó que la migración se ejecutó manualmente. No sustituye una inspección remota ni la validación con cuentas autorizadas.

## 4. La operación sin señal

### Declaración

La operación offline es **guardar o actualizar un diseño de corte del cliente sin conexión** para que pueda continuar personalizándolo si pierde temporalmente Internet. El cliente mantiene su edición en IndexedDB y muestra `Pendiente`; esto significa guardado local, no confirmación de Supabase.

### Implementación y regla

1. Los estilos públicos se conservan en Cache Storage (estrategia S13) y en IndexedDB con la hora de actualización disponible. Los diseños heredados de `localStorage` se copian idempotentemente al almacén de dispositivo y el origen no se elimina.
2. Los diseños, borradores y operaciones de cuenta se particionan por el UUID Auth propietario. Un perfil previamente validado permite recuperar y editar su copia local, pero no concede autorización remota. El servidor valida `auth.uid()` en cada sincronización.
3. La cola persiste UUID de operación, propietario, tipo, diseño, datos, versión esperada, fecha, intentos, estado y marcador de primer intento. La edición de una operación ya intentada no cambia su payload ni su clave idempotente.
4. La sincronización se inicia al recuperar conexión, al cargar el perfil cliente y desde la opción accesible de reintento. Antes de llamar RPC se valida el usuario contra Auth; además, la RPC recibe el UUID esperado del propietario y lo compara con `auth.uid()`. Los errores temporales tienen reintentos limitados y progresivos. La operación solo se retira de IndexedDB después de una respuesta válida de Supabase y de guardar la respuesta local.
5. La regla de conflicto es compare-and-set: `002_sincronizacion_offline.sql` solo actualiza si el diseño sigue perteneciendo al cliente, no está finalizado y `actualizado_en` coincide con la versión leída. Según confirmación del responsable, 002 se ejecutó manualmente; la respuesta real de conflicto aún no se ha probado. Un conflicto conserva el diseño local, recupera la versión remota sin reemplazarlo y ofrece reaplicar explícitamente el trabajo local sobre la nueva versión. Esa acción crea una operación nueva; un diseño remoto `Finalizado` no se reabre.
6. La RPC registra el UUID y payload en la misma transacción que el cambio. Repetir una solicitud tras perder la respuesta devuelve el resultado solo si el payload coincide y la versión resultante no cambió posteriormente; de lo contrario, informa conflicto. Esto depende de aplicar la migración 002.
7. El Service Worker mantiene Cache First para estáticos, Network First para navegación y la caché del catálogo público. Excluye el recurso del módulo de pago, no intercepta ni guarda respuestas privadas y no borra IndexedDB al actualizarse.
8. No se encolan pagos, aceptación/rechazo de envíos ni cambios de estado sensibles. Finalizar y pagar requieren conexión; la interfaz valida Auth y RLS/RPC siguen siendo la autoridad para cualquier escritura remota.

### Estado y limitación

La capa local, los borradores por usuario, la persistencia de diseños y la cola ya están implementados. El cliente no presenta un cambio como guardado en Supabase antes de confirmación. Según confirmación del responsable, las migraciones 001 y 002 se ejecutaron manualmente y devolvieron `Success. No rows returned`; no se repitieron ni se verificaron de forma independiente en este bloque. Por ello, la sincronización real, la idempotencia en PostgreSQL, el conflicto entre dos sesiones y la prueba de respuesta perdida siguen sin validación de extremo a extremo.

No volver a ejecutar 001, 002 ni 003. Para un nuevo diagnóstico de solo lectura, `docs/hito3/migraciones/diagnostico_solo_lectura.sql` puede ejecutarse desde Supabase SQL Editor. La corrección de las RPC está en `docs/hito3/migraciones/004_corregir_ambiguedad_usuario_id.sql` y requiere aplicación manual. Los resultados locales de las pruebas y sus limitaciones se registran en `docs/hito3/sincronizacion-offline.md`.

## 5. El contrato del módulo de pago

Este es el **contrato oficial del Hito 3** y coincide con la implementación integrada. La declaración histórica de S13 permanece sin cambios en [`Declaracion-Hito3.md`](./S13/Declaracion-Hito3.md) (ruta desde `docs/`: `S13/Declaracion-Hito3.md`); sus nombres/eventos anteriores no reemplazan este contrato.

### Elemento y carga

- Elemento web: `<modulo-pago>`.
- Framework: Lit con TypeScript.
- Aplicación independiente en `modulo-pago/`, con su propio `package.json` y compilación.
- La aplicación principal carga el módulo dinámicamente mediante un `<script type="module">`.
- Dirección pública del módulo: pendiente; no se inventa una URL.
- El proyecto Render independiente y `VITE_MODULO_PAGO_URL` deben configurarse antes de publicar la aplicación principal. El build local produce `modulo-pago.js` y una demo marcada como ficticia.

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
- La migración 001 agrega costo de servicio nullable y estado de pago `Pendiente`/`Pagado`, y captura el costo cuando la barbería acepta. Según confirmación del responsable, 001/002/003 ya se ejecutaron manualmente; esta implementación no los repite. La prueba de envío identificó SQLSTATE 42702 por el nombre ambiguo `usuario_id` en las RPC de envío/respuesta. La migración correctiva 004 está pendiente de aplicación manual; después deben completarse las pruebas autorizadas de envío, aceptación y pago. La simulación del cliente no es un cobro y no debe considerarse evidencia de pago real.
- La aplicación principal nunca envía el monto del evento al RPC como importe autorizado: Supabase vuelve a comprobar usuario, rol, propiedad, estado, costo, cupón e idempotencia, y calcula el importe final. El módulo no emite ni persiste número, vencimiento o código de seguridad.

## 6. El asistente con IA

Se prevé un asistente para orientar la descripción/personalización de un corte mediante Gemini, invocado desde una Supabase Edge Function. La clave de Gemini permanecerá en secretos del servidor; nunca se incluirá en el frontend, el repositorio ni los registros.

No existe actualmente la Edge Function, la integración Gemini ni una interfaz de asistente. Quedan pendientes el contrato de solicitud/respuesta, límites, privacidad y retención, manejo de errores, controles de uso y pruebas. El asistente no debe crear ni cambiar datos de negocio sin confirmación explícita del cliente.

## 7. El embudo

El flujo de producto que se desea medir es:

1. Visita a la aplicación publicada.
2. Inicio y guardado de un diseño.
3. Edición y finalización.
4. Envío a una barbería.
5. Aceptación o rechazo.
6. Inicio de pago simulado elegible y resultado.

`BIENVENIDA10` se conserva cuando la URL contiene `ref=tiktok` y se aplica en el módulo de pago simulado elegible. No hay embudo conectado ni analítica externa. Los eventos, métricas, consentimiento/aviso, minimización de datos y herramienta se decidirán antes de instrumentar seguimiento. No se deben cargar cuentas, identificadores, resultados ni cifras ficticias en este documento.

## 8. Recuadro de cumplimiento

| Criterio | Estado a la fecha de esta preparación |
|---|---|
| Producto terminado, conservando el trabajo previo | Parcial: Auth, perfiles/roles, diseños y envíos remotos se implementaron; 001/002 se reportaron aplicadas. Faltan pruebas reales de extremo a extremo. Persisten los flujos locales heredados. |
| Publicación HTTPS, Open Graph, privacidad y confirmación de correo | Pendiente: no hay publicación o política documentada; la confirmación requiere configuración en Supabase y validación antes del despliegue. |
| Pruebas con cinco usuarios fuera del curso | Pendiente: existe guion preliminar en [`guion-preliminar.md`](./hito3/pruebas/guion-preliminar.md); no hay participantes ni resultados registrados. |
| Cupón, embudo y analítica externa | Parcial: cupón BIENVENIDA10 implementado en la ruta referida; embudo y analítica externa pendientes. |
| Operación offline con IndexedDB, sync y conflictos | Parcial: IndexedDB, borradores por cuenta, cola, mensajes y protección de versión implementados. 001/002 se reportaron aplicadas; sincronización remota y conflictos reales requieren pruebas autorizadas. Ver §4 y `docs/hito3/sincronizacion-offline.md`. |
| Microfrontend de pago independiente en Lit | Parcial: Lit/TypeScript e integración compilados localmente. Migración correctiva 004, pruebas remotas, URL pública y CORS Render pendientes; contrato oficial en §5. |
| Aplicación instalable | Parcial: manifest, iconos, Service Worker y evidencia S13 existen; producción HTTPS requiere verificación. |
| Gemini mediante Edge Function | Pendiente; decisión documentada en §6. |
| Decisiones técnicas | Parcial: decisiones de preparación en [`decisiones.md`](./decisiones.md); las que dependen de implementación/usuarios quedan pendientes. |
| Navegación por teclado y lector de pantalla | Parcial: hay semántica y soporte de foco; falta validación actual manual. |
| Auditoría automatizada inicial de accesibilidad | Realizada antes de las correcciones: cero violaciones, 41 reglas aprobadas y una comprobación de contraste incompleta. Ver [`accesibilidad/INFORME-ANTES.md`](./hito3/accesibilidad/INFORME-ANTES.md). |
| Adaptación visual y auditorías posteriores | Responsive existente; auditoría posterior y pruebas con usuarios pendientes. |

### Referencias heredadas

- Contrato de datos, vistas y matriz original de Hito 2: [`hito2_hoja.md`](./hito2_hoja.md).
- Esquema base del Hito 3: [`hito3/esquema.sql`](./hito3/esquema.sql), derivado del esquema Hito 2. 001/002/003 se reportaron ejecutadas manualmente; 004 correctiva está pendiente de ejecución.
- Decisiones anteriores y nuevas: [`decisiones.md`](./decisiones.md).
- Evidencia histórica S13, sin alteraciones: [`S13/`](./S13/).
