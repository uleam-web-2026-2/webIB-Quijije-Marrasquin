# Hito 3 — Corte Ideal

> Estado de esta hoja: preparación documental. Las direcciones públicas y las funcionalidades aún no disponibles se indican como pendientes; no se presentan como implementadas.

## 1. Direcciones y acceso

| Recurso | Dirección/forma de acceso | Estado |
|---|---|---|
| Aplicación local | Ejecutar `npm run dev` en la raíz del proyecto; Vite muestra la dirección local en la terminal (en esta inspección: `http://localhost:5173/`). | Disponible para desarrollo local; no es una dirección pública. |
| Aplicación publicada | Dirección HTTPS, dominio y proceso de despliegue. | Pendiente; no hay una URL pública ni configuración de hosting documentada. |
| Supabase | Variables locales `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`; no registrar sus valores en documentación. | La lectura pública de `estilos_base` respondió HTTP 200 durante el diagnóstico. El alta de cuentas, los permisos actuales y la URL de producción deben verificarse antes de publicar. |
| Cuenta de usuario | Inicio de sesión Supabase disponible para cuentas existentes. | No hay formulario de registro ni credenciales de prueba documentadas. No se publican cuentas ni identificadores. |
| Microfrontend de pago | Aplicación independiente prevista en `modulo-pago/`, cargada dinámicamente por la aplicación principal. | Pendiente; no existe aún aplicación ni dirección pública. |
| Asistente | Futuro endpoint de Supabase Edge Function que utilizará Gemini. | Pendiente; no existe función ni endpoint. |

No usar una dirección local como URL de entrega. Antes de publicar, definir el dominio, configurar HTTPS, confirmar correo y preparar política de privacidad y metadatos Open Graph.

## 2. Vista × consulta

| Vista/flujo | Datos y operación observados | Función/tabla | Estado |
|---|---|---|---|
| Personalizar corte | Carga opciones de estilo y permite crear/editar un diseño local. | `obtenerEstilosBase()`; `estilos_base`; `guardarDiseño()` y almacenamiento local en `src/lib/diseños.ts`. | Implementado; el formulario se conserva. |
| Guardar diseño remoto | Crea un borrador para el cliente autenticado. | `obtenerIdClientePorUsuario()`, `crearDisenoCorte()`; `clientes`, `disenos_corte`. | Implementado; no hay actualización remota de características en la interfaz actual. |
| Mis diseños | Lista, abre detalle y permite editar diseños locales no finalizados. | `cargarDiseños()`, `guardarDiseños()`; `localStorage`. | Implementado localmente. |
| Diseños de Supabase | Lista diseños visibles según RLS, filtra por estado y permite consultar detalle relacionado. | `obtenerDisenosAutorizados()`, `obtenerDisenoConEstiloPorId()`; `disenos_corte` y relación `estilos_base`. | Implementado para una sesión autenticada. |
| Inicio/cierre de sesión | Autentica una cuenta ya existente y comprueba la sesión restaurada. | Supabase Auth `signInWithPassword()` y `signOut()`. | Implementado; registro y flujo de confirmación de correo pendientes. |
| Barberías | Lista y selecciona barberías del catálogo incluido en el cliente. | `barberiasRegistradas`; no consulta `public.barberias` desde esta vista. | Implementado con datos locales. |
| Envío | Revisa y almacena una copia local de un diseño finalizado. | `confirmarEnvio()`, `cargarEnvios()`, `guardarEnvios()`; `localStorage`. | Implementado solo en este navegador; no se inserta en `envios_diseno` ni se notifica a una barbería. |
| Panel de barbería | Filtra localmente los envíos por barbería y los muestra. | `enviosRecibidos`; almacenamiento local. | Vista de demostración local; no autentica barberías ni permite aceptar/rechazar. |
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

La diferencia entre la matriz original de Hito 2 y la política posterior de actualización de estado se conserva para aclaración; no se afirma que la política haya sido desplegada recientemente. El archivo SQL es documentación versionada, no prueba de ejecución remota.

## 4. La operación sin señal

### Declaración

La operación offline elegida es **guardar o actualizar un diseño de corte propio mientras se pierde temporalmente la conexión**. Así el cliente puede continuar describiendo su corte sin depender de una conexión permanente. La experiencia actual solo guarda diseños locales en `localStorage`; la cola durable y la sincronización descritas aquí son un objetivo futuro, no una capacidad implementada.

### Comportamiento futuro requerido

1. Solo un cliente autenticado con identidad de Supabase validada puede crear una operación pendiente de un diseño suyo. No se encolan cambios anónimos ni acciones de barbería.
2. Guardar la operación en IndexedDB, particionada por `user_id`, con un identificador de operación único, el diseño y la versión/precondición observada. Debe sobrevivir recargas y cierre/reapertura del navegador.
3. La interfaz informa mediante texto visible y anunciable que la operación está `Pendiente`; no depende únicamente de color.
4. Al recuperar conectividad, y también al iniciar la aplicación, la sincronización procesa automáticamente solo la partición de la sesión autenticada correspondiente. Los reintentos usan el mismo identificador para evitar duplicados.
5. El servidor es fuente de verdad: aplicar el cambio solo si la fila sigue siendo del mismo cliente, sigue en un estado editable (`Borrador` o `Personalizado`) y conserva la versión que vio el cliente offline. La implementación debe hacer la comparación y escritura de forma atómica en el servidor; no existe todavía una función RPC de sincronización ni se inventa aquí su nombre.
6. Si la precondición falla, conservar la operación como conflicto pendiente, no sobrescribir la versión remota y mostrar el conflicto. El cliente compara la copia local con el último diseño remoto; si el diseño aún se puede editar, reaplica manualmente los cambios deseados sobre esa versión y crea una operación nueva con la nueva precondición. Si el diseño remoto ya está `Finalizado`, no se reabre ni se aplica el cambio.
7. El rol de barbería no modifica diseños del cliente. Sus futuras decisiones sobre envíos se realizan online y por separado de esta cola.
8. No se realizan ni encolan pagos sin conexión. El pago simulado exige conexión y un envío aceptado.

El campo `actualizado_en` existe en el modelo, pero la comparación atómica, actualización de versión, deduplicación del lado servidor y eventual RPC deben diseñarse e implementarse antes de anunciar sincronización offline.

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
- El esquema actual no contiene costo de servicio ni estado de pago; su persistencia y la autorización del cambio quedan pendientes de diseño e implementación. No se ejecutarán cambios SQL remotos en esta fase.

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
| Producto terminado, conservando el trabajo previo | Parcial: la aplicación existente compila; envíos/panel remotos y roles de barbería faltan. |
| Publicación HTTPS, Open Graph, privacidad y confirmación de correo | Pendiente: no hay publicación o política documentada; falta registro/confirmación. |
| Pruebas con cinco usuarios fuera del curso | Pendiente: existe guion preliminar en [`guion-preliminar.md`](./hito3/pruebas/guion-preliminar.md); no hay participantes ni resultados registrados. |
| Cupón, embudo y analítica externa | Pendiente; el cupón se especifica como contrato futuro en §5. |
| Operación offline con IndexedDB, sync y conflictos | Pendiente de implementación; declaración y regla previstas en §4. |
| Microfrontend de pago independiente en Lit | Pendiente; contrato oficial definido en §5. |
| Aplicación instalable | Parcial: manifest, iconos, Service Worker y evidencia S13 existen; producción HTTPS requiere verificación. |
| Gemini mediante Edge Function | Pendiente; decisión documentada en §6. |
| Decisiones técnicas | Parcial: decisiones de preparación en [`decisiones.md`](./decisiones.md); las que dependen de implementación/usuarios quedan pendientes. |
| Navegación por teclado y lector de pantalla | Parcial: hay semántica y soporte de foco; falta validación actual manual. |
| Auditoría automatizada inicial de accesibilidad | Realizada antes de las correcciones: cero violaciones, 41 reglas aprobadas y una comprobación de contraste incompleta. Ver [`accesibilidad/INFORME-ANTES.md`](./hito3/accesibilidad/INFORME-ANTES.md). |
| Adaptación visual y auditorías posteriores | Responsive existente; auditoría posterior y pruebas con usuarios pendientes. |

### Referencias heredadas

- Contrato de datos, vistas y matriz original de Hito 2: [`hito2_hoja.md`](./hito2_hoja.md).
- Esquema base del Hito 3: [`hito3/esquema.sql`](./hito3/esquema.sql), copia de `hito2_esquema.sql`, no ejecutada.
- Decisiones anteriores y nuevas: [`decisiones.md`](./decisiones.md).
- Evidencia histórica S13, sin alteraciones: [`S13/`](./S13/).
