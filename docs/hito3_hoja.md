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
| Guardar/actualizar sin conexión | Encolar un cambio de diseño, indicar `Pendiente` y sincronizar al volver la red. | IndexedDB, sincronización e idempotencia aún no implementadas. | Pendiente. Ver §4. |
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

La operación offline elegida es **guardar o actualizar un diseño de corte propio mientras se pierde temporalmente la conexión**. Así el cliente puede continuar describiendo su corte sin depender de una conexión permanente. La experiencia actual solo guarda diseños locales en `localStorage`; la cola durable y la sincronización descritas aquí son un objetivo futuro, no una capacidad implementada.

### Comportamiento futuro requerido

1. Solo un cliente autenticado con identidad de Supabase validada puede crear una operación pendiente de un diseño suyo. No se encolan cambios anónimos ni acciones de barbería.
2. Guardar la operación en IndexedDB, particionada por `user_id`, con un identificador de operación único, el diseño y la versión/precondición observada. Debe sobrevivir recargas y cierre/reapertura del navegador.
3. La interfaz informa mediante texto visible y anunciable que la operación está `Pendiente`; no depende únicamente de color.
4. Al recuperar conectividad, y también al iniciar la aplicación, la sincronización procesa automáticamente solo la partición de la sesión autenticada correspondiente. Los reintentos usan el mismo identificador para evitar duplicados.
5. El servidor es fuente de verdad: aplicar el cambio solo si la fila sigue siendo del mismo cliente, sigue en un estado editable (`Borrador` o `Personalizado`) y conserva la versión que vio el cliente offline. La escritura online ya compara `actualizado_en` junto con el estado e identificador en una única petición condicional; el trigger SQL de Hito 3 actualiza la versión. La cola offline, su RPC atómico e idempotencia de sincronización aún no están implementados.
6. Si la precondición falla, conservar la operación como conflicto pendiente, no sobrescribir la versión remota y mostrar el conflicto. El cliente compara la copia local con el último diseño remoto; si el diseño aún se puede editar, reaplica manualmente los cambios deseados sobre esa versión y crea una operación nueva con la nueva precondición. Si el diseño remoto ya está `Finalizado`, no se reabre ni se aplica el cambio.
7. El rol de barbería no modifica diseños del cliente. Sus futuras decisiones sobre envíos se realizan online y por separado de esta cola.
8. No se realizan ni encolan pagos sin conexión. El pago simulado exige conexión y un envío aceptado.

El campo `actualizado_en` existe en el modelo y el cliente remoto ya lo usa como precondición para evitar sobrescrituras online. La sincronización offline, su deduplicación persistente y una RPC específica siguen pendientes; la migración con el trigger todavía no se ha aplicado.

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
| Operación offline con IndexedDB, sync y conflictos | Pendiente; declaración y regla en §4. La comparación de versión online ya está implementada en el cliente. |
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
