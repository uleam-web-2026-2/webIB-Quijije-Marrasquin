# Hito 3 — Corte Ideal

> Estado de esta hoja: preparación documental. Las direcciones públicas y las funcionalidades aún no disponibles se indican como pendientes; no se presentan como implementadas.

## 1. Direcciones y acceso

| Recurso | Dirección/forma de acceso | Estado |
|---|---|---|
| Aplicación local | Ejecutar `npm run dev` en la raíz del proyecto; Vite muestra la dirección local en la terminal (en esta inspección: `http://localhost:5173/`). | Disponible para desarrollo local; no es una dirección pública. |
| Aplicación publicada | Dirección HTTPS, dominio y proceso de despliegue. | Pendiente; no hay una URL pública ni configuración de hosting documentada. |
| Supabase | Variables locales `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`; no registrar sus valores en documentación. | La lectura pública de `estilos_base` respondió HTTP 200 durante el diagnóstico. Se añadió soporte cliente para registro, recuperación, perfiles, roles y consultas remotas; falta aplicar y validar la migración indicada abajo. |
| Cuenta de usuario | Formularios de registro de cliente, inicio de sesión, recuperación y actualización de contraseña. El rol se deriva del perfil devuelto por RPC y no de metadatos de registro. | Implementado en el cliente; confirmación por correo, redirecciones permitidas y plantilla de Auth requieren configuración y prueba manual en Supabase. No se publican cuentas ni identificadores. |
| Migración de roles y envíos | `docs/hito3/migraciones/001_roles_diseno_envios.sql`. | Borrador incremental local; no ejecutado en Supabase. Aplicarlo solo después de revisar el preflight y el inventario real de políticas. |
| Microfrontend de pago | Aplicación independiente prevista en `modulo-pago/`, cargada dinámicamente por la aplicación principal. | Pendiente; no existe aún aplicación ni dirección pública. |
| Asistente | Futuro endpoint de Supabase Edge Function que utilizará Gemini. | Pendiente; no existe función ni endpoint. |

No usar una dirección local como URL de entrega. Antes de publicar, definir el dominio, configurar HTTPS, confirmar correo y preparar política de privacidad y metadatos Open Graph.

### Acciones manuales de Supabase pendientes

1. Revisar y aplicar `docs/hito3/migraciones/001_roles_diseno_envios.sql` desde SQL Editor solo después de comprobar el inventario real de políticas y duplicados. No ejecutar el SQL de forma automática desde el cliente.
2. En Auth, habilitar confirmación de correo y agregar las URLs locales/de producción que correspondan a los redirect URLs permitidos; verificar las plantillas de confirmación y recuperación.
3. Para una cuenta de barbería, crear/confirmar la cuenta Auth y asociarla administrativamente a una fila real de `barberias`. Como el trigger crea primero el perfil cliente, desvincular ese `usuario_id` con `UPDATE clientes SET usuario_id = NULL` (sin eliminar filas) antes de asignar el usuario a la barbería. Verificar que ambas asignaciones afecten exactamente una fila y que la cuenta tenga un único rol.
4. Configurar un costo real únicamente tras confirmarlo con el negocio; no se asigna un importe ficticio. Si queda `NULL`, el envío no será elegible para pago.

## 2. Vista × consulta

| Vista/flujo | Datos y operación observados | Función/tabla | Estado |
|---|---|---|---|
| Personalizar corte | Carga opciones de estilo y permite crear/editar un diseño local. | `obtenerEstilosBase()`; `estilos_base`; `guardarDiseño()` y almacenamiento local en `src/lib/diseños.ts`. | Implementado; el formulario se conserva. |
| Guardar/editar/finalizar diseño remoto | Crea borradores, actualiza características con precondición `actualizado_en` y permite únicamente las transiciones previstas por la máquina de estados. | `crearDisenoCorte()`, `actualizarDisenoCorte()`, `actualizarEstadoDisenoCorte()`; `clientes`, `disenos_corte`. | Código implementado; requiere la migración Hito 3 aplicada y validación con cuentas reales. |
| Mis diseños | Lista, abre detalle y permite editar diseños locales no finalizados. | `cargarDiseños()`, `guardarDiseños()`; `localStorage`. | Implementado localmente. |
| Diseños de Supabase | Lista diseños visibles según RLS, filtra por estado y permite consultar detalle relacionado. | `obtenerDisenosAutorizados()`, `obtenerDisenoConEstiloPorId()`; `disenos_corte` y relación `estilos_base`. | Implementado para una sesión autenticada. |
| Roles, perfil y autenticación | Cliente se crea por trigger de Auth; las cuentas de barbería se asignan administrativamente. La aplicación rechaza perfiles ambiguos. | `hito3_obtener_mi_cliente()`, `hito3_obtener_mi_barberia()`; `clientes`, `barberias`. | Cliente implementado; depende de la migración no aplicada y de asignación administrativa segura de barberías. |
| Barberías | Consulta el catálogo real de Supabase con acceso solo a sus columnas públicas; conserva también el catálogo local heredado. | `obtenerBarberiasDisponibles()`; `barberias`. | Código implementado; consulta real disponible tras revisar privilegios/políticas desplegadas. Los datos locales siguen siendo solo demostración. |
| Envío | Envía un diseño remoto Finalizado a una barbería; RPC aplica propiedad, estado e idempotencia. Muestra los estados remotos del cliente. | `enviarDisenoABarberia()`, RPC `hito3_enviar_diseno_a_barberia()`, `obtenerEnviosCliente()`; `envios_diseno`. | Código implementado; depende de migración no aplicada y de prueba manual. El envío local heredado continúa almacenándose solo en el navegador. |
| Panel de barbería | Consulta solicitudes asociadas a la barbería autenticada y permite aceptar/rechazar solo las recibidas. | `obtenerEnviosBarberia()`, RPC `hito3_responder_envio()`; `envios_diseno`, `disenos_corte`, `clientes`. | Código implementado; depende de migración, perfil administrativo único y prueba real. La demostración local previa se conserva separada. |
| Guardar/actualizar sin conexión | Guardar localmente un borrador de diseño del cliente; la operación pendiente se sincroniza al recuperar conexión y al iniciar sesión. | IndexedDB `corte-ideal-offline`, almacenes `disenos`, `borradores`, `operaciones`, `metadatos`; RPC futura `hito3_sincronizar_diseno()`. | Persistencia local y cola implementadas. La RPC requiere aplicar 001 y 002 antes de confirmar sincronización remota. Ver §4 y `docs/hito3/sincronizacion-offline.md`. |
| Pago | Pagar solo un envío aceptado y de costo mayor que cero. | Microfrontend Lit `modulo-pago`. | Pendiente. Ver §5. |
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

La diferencia entre la matriz original de Hito 2 y la política posterior de actualización de estado se conserva para aclaración. La matriz de Hito 2 describe el esquema documentado antes de esta implementación. La matriz objetivo de la migración se incluye por separado y no implica que sus políticas/grants estén desplegados.

### Matriz objetivo Hito 3 (pendiente de aplicar)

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

Esta tabla expresa el diseño propuesto por `001_roles_diseno_envios.sql`. No sustituye una inspección remota ni la aplicación manual del SQL.

## 4. La operación sin señal

### Declaración

La operación offline es **guardar o actualizar un diseño de corte del cliente sin conexión** para que pueda continuar personalizándolo si pierde temporalmente Internet. El cliente mantiene su edición en IndexedDB y muestra `Pendiente`; esto significa guardado local, no confirmación de Supabase.

### Implementación y regla

1. Los estilos públicos se conservan en Cache Storage (estrategia S13) y en IndexedDB con la hora de actualización disponible. Los diseños heredados de `localStorage` se copian idempotentemente al almacén de dispositivo y el origen no se elimina.
2. Los diseños, borradores y operaciones de cuenta se particionan por el UUID Auth propietario. Un perfil previamente validado permite recuperar y editar su copia local, pero no concede autorización remota. El servidor valida `auth.uid()` en cada sincronización.
3. La cola persiste UUID de operación, propietario, tipo, diseño, datos, versión esperada, fecha, intentos, estado y marcador de primer intento. La edición de una operación ya intentada no cambia su payload ni su clave idempotente.
4. La sincronización se inicia al recuperar conexión, al cargar el perfil cliente y desde la opción accesible de reintento. Antes de llamar RPC se valida el usuario contra Auth; además, la RPC recibe el UUID esperado del propietario y lo compara con `auth.uid()`. Los errores temporales tienen reintentos limitados y progresivos. La operación solo se retira de IndexedDB después de una respuesta válida de Supabase y de guardar la respuesta local.
5. La regla de conflicto es compare-and-set: `002_sincronizacion_offline.sql` solo actualiza si el diseño sigue perteneciendo al cliente, no está finalizado y `actualizado_en` coincide con la versión leída. Un conflicto conserva el diseño local, recupera la versión remota sin reemplazarlo y ofrece reaplicar explícitamente el trabajo local sobre la nueva versión. Esa acción crea una operación nueva; un diseño remoto `Finalizado` no se reabre.
6. La RPC registra el UUID y payload en la misma transacción que el cambio. Repetir una solicitud tras perder la respuesta devuelve el resultado solo si el payload coincide y la versión resultante no cambió posteriormente; de lo contrario, informa conflicto. Esto depende de aplicar la migración 002.
7. El Service Worker mantiene Cache First para estáticos, Network First para navegación y la caché del catálogo público. No intercepta ni guarda respuestas privadas y no borra IndexedDB al actualizarse.
8. No se encolan pagos, aceptación/rechazo de envíos ni cambios de estado sensibles. Finalizar requiere conexión; RLS y las funciones de Supabase siguen siendo la autoridad para cualquier escritura remota.

### Estado y limitación

La capa local, los borradores por usuario, la persistencia de diseños y la cola ya están implementados. El cliente no presenta un cambio como guardado en Supabase antes de confirmación. La función remota `hito3_sincronizar_diseno()` está preparada en `docs/hito3/migraciones/002_sincronizacion_offline.sql`, pero aún no se ha ejecutado. La migración 001 también sigue pendiente, de modo que la sincronización real, la idempotencia en PostgreSQL, el conflicto entre dos sesiones y la prueba de respuesta perdida no pueden declararse validados.

Antes de ejecutar cualquier migración, ejecutar primero `docs/hito3/migraciones/diagnostico_solo_lectura.sql` desde Supabase SQL Editor y revisar sus resultados. No se ha hecho ninguna modificación remota. Los resultados locales de las pruebas y sus limitaciones se registran en `docs/hito3/sincronizacion-offline.md`.

## 5. El contrato del módulo de pago

Este es el **contrato oficial del Hito 3** y debe coincidir exactamente con el código que se implemente. La declaración histórica de S13 permanece sin cambios en [`Declaracion-Hito3.md`](./S13/Declaracion-Hito3.md) (ruta desde `docs/`: `S13/Declaracion-Hito3.md`); sus nombres/eventos anteriores no reemplazan este contrato.

### Elemento y carga

- Elemento web: `<modulo-pago>`.
- Framework: Lit con TypeScript.
- Aplicación independiente en `modulo-pago/`, con su propio `package.json` y compilación.
- La aplicación principal cargará el módulo dinámicamente mediante un `<script type="module">`.
- Dirección pública del módulo: pendiente; no se inventa una URL.

### Atributos

| Atributo | Tipo | Requisito |
|---|---|---|
| `monto` | `number` | Costo del servicio, mayor que cero. |
| `pedido` | `string` | Identificador del envío aceptado o servicio que se paga. |
| `cupon` | `string` | Opcional; `BIENVENIDA10` descuenta 10 %. |

### Eventos y `detail`

Los eventos serán `CustomEvent` con estos detalles públicos mínimos:

```ts
interface PagoCompletadoDetail {
  pedido: string;
  monto: number; // Total simulado cobrado después del descuento, en USD.
  moneda: 'USD';
  cupon: string | null;
}

interface PagoRechazadoDetail {
  pedido: string;
  motivo: 'tarjeta_rechazada' | 'servicio_no_elegible' | 'monto_invalido';
}
```

- `pago-completado`: se emite únicamente cuando la simulación aprueba el pago.
- `pago-rechazado`: se emite cuando la tarjeta de prueba se rechaza o el pedido no cumple las condiciones.
- No incluir números de tarjeta, vencimiento, código de seguridad ni datos equivalentes en eventos, mensajes de consola, analítica, logs o almacenamiento. Los datos ingresados para comparar con las tarjetas de prueba se mantienen solo en memoria durante la simulación.

### Reglas del flujo

- Pago **exclusivamente simulado**; no aceptar ni procesar tarjetas reales.
- Tarjeta de prueba `4242 4242 4242 4242`: aprobada. Tarjeta de prueba `4000 0000 0000 0002`: rechazada. Usar ambas únicamente en el módulo de simulación.
- Cupón `BIENVENIDA10`: descuento del 10 % sobre el costo del servicio.
- Solo puede iniciarse pago online para un envío que ya esté `Aceptado` por la barbería y tenga costo mayor que cero.
- `Pagado` será un estado del pago, separado de los estados de envío `Recibido`, `Aceptado` y `Rechazado`. Solo el evento exitoso validado podrá producir el cambio a `Pagado`; no habrá selector ni botón para escogerlo manualmente.
- La migración local agrega costo de servicio nullable y estado de pago `Pendiente`/`Pagado`, y captura el costo cuando la barbería acepta. El archivo no se ha ejecutado. El módulo de pago y una operación server-side para validar el evento de pago siguen pendientes; no se puede marcar `Pagado` desde la interfaz.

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

No hay cupón implementado, embudo conectado ni analítica externa en el estado actual. Los eventos, métricas, consentimiento/aviso, minimización de datos y herramienta se decidirán antes de instrumentar seguimiento. No se deben cargar cuentas, identificadores, resultados ni cifras ficticias en este documento.

## 8. Recuadro de cumplimiento

| Criterio | Estado a la fecha de esta preparación |
|---|---|
| Producto terminado, conservando el trabajo previo | Parcial: se añadió código para Auth, perfiles/roles, diseños y envíos remotos; requiere migración y pruebas reales. Persisten los flujos locales heredados. |
| Publicación HTTPS, Open Graph, privacidad y confirmación de correo | Pendiente: no hay publicación o política documentada; la confirmación requiere configuración en Supabase y validación antes del despliegue. |
| Pruebas con cinco usuarios fuera del curso | Pendiente: existe guion preliminar en [`guion-preliminar.md`](./hito3/pruebas/guion-preliminar.md); no hay participantes ni resultados registrados. |
| Cupón, embudo y analítica externa | Pendiente; el cupón se especifica como contrato futuro en §5. |
| Operación offline con IndexedDB, sync y conflictos | Parcial: IndexedDB, borradores por cuenta, cola, mensajes y protección de versión están implementados. La sincronización real depende de migraciones 001/002 aún no aplicadas y de pruebas con cuentas reales. Ver §4 y `docs/hito3/sincronizacion-offline.md`. |
| Microfrontend de pago independiente en Lit | Pendiente; contrato oficial definido en §5. |
| Aplicación instalable | Parcial: manifest, iconos, Service Worker y evidencia S13 existen; producción HTTPS requiere verificación. |
| Gemini mediante Edge Function | Pendiente; decisión documentada en §6. |
| Decisiones técnicas | Parcial: decisiones de preparación en [`decisiones.md`](./decisiones.md); las que dependen de implementación/usuarios quedan pendientes. |
| Navegación por teclado y lector de pantalla | Parcial: hay semántica y soporte de foco; falta validación actual manual. |
| Auditoría automatizada inicial de accesibilidad | Realizada antes de las correcciones: cero violaciones, 41 reglas aprobadas y una comprobación de contraste incompleta. Ver [`accesibilidad/INFORME-ANTES.md`](./hito3/accesibilidad/INFORME-ANTES.md). |
| Adaptación visual y auditorías posteriores | Responsive existente; auditoría posterior y pruebas con usuarios pendientes. |

### Referencias heredadas

- Contrato de datos, vistas y matriz original de Hito 2: [`hito2_hoja.md`](./hito2_hoja.md).
- Esquema base del Hito 3: [`hito3/esquema.sql`](./hito3/esquema.sql), derivado del esquema Hito 2. Cambios incrementales propuestos en [`001_roles_diseno_envios.sql`](./hito3/migraciones/001_roles_diseno_envios.sql); no ejecutado.
- Decisiones anteriores y nuevas: [`decisiones.md`](./decisiones.md).
- Evidencia histórica S13, sin alteraciones: [`S13/`](./S13/).
