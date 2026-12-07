# Autenticacion y solicitudes de barberia

## Estado real comprobado

- El registro de nuevas cuentas esta habilitado en Supabase.
- La confirmacion de correo esta habilitada.
- La URL del sitio es `https://corte-ideal.onrender.com`.
- Las redirecciones autorizadas incluyen `https://corte-ideal.onrender.com/` y las URLs locales de desarrollo.
- No hay SMTP personalizado habilitado.
- El limite visible de Auth es de 2 correos por hora con el proveedor predeterminado; Supabase restringe ademas esos envios a direcciones autorizadas del equipo.
- Supabase registra eventos `mail.send` de confirmacion y solicitudes de autenticacion.
- El proyecto tambien muestra una alerta temporal de CPU y Disk I/O altos.
- No se considero una alerta aislada de infraestructura como causa demostrada de Auth.

## Correccion de mensajes

La reproducción en producción confirmó que el formulario sí enviaba la solicitud:
`POST /auth/v1/token` respondió `400 invalid_credentials` a una prueba con datos
sintéticos. La alerta se había renderizado después de los tres formularios y
quedaba debajo del viewport (coordenada vertical 976 px con viewport de 900 px).
Por eso el usuario no veía el rechazo aunque el manejador sí lo había recibido.

La instancia revisada servía el commit `38717da` y referenciaba
`/assets/index-7gHewr5e.js` después de recargar. Una pestaña abierta antes del
despliegue conservaba el bundle anterior; las pestañas abiertas deben recargarse
para recibir el HTML actualizado. La navegación del Service Worker es
network-first y no intercepta solicitudes POST.

La interfaz mantiene las operaciones existentes y ahora:

- muestra una espera accesible al iniciar sesion, crear cuenta, recuperar o cambiar la contraseña;
- presenta los mensajes de inicio, registro y recuperación inmediatamente después de su formulario correspondiente;
- usa `role="status"` y `aria-live="polite"` para esperas y mensajes exitosos;
- usa `role="alert"` y `aria-live="assertive"` para errores;
- distingue credenciales incorrectas, correo sin confirmar, límite de envío de correos, límites generales, cuentas existentes, contraseñas débiles y fallos de red;
- conserva el formulario manual y las demás funcionalidades.

La prueba de contraseña incorrecta en producción recibió el HTTP 400 esperado
en aproximadamente 796 ms y generó el mensaje “El correo o la contraseña no
son correctos.”. Esta prueba no valida un registro nuevo ni el envío/entrega de
correo. No se envió un correo sintético: la confirmación de correo sigue activa,
el SMTP personalizado no está habilitado y el límite visible es de 2 correos
por hora. Para validar un registro completo hace falta una dirección legítima
cuyo titular pueda abrir el enlace.

No se atribuye el problema a la alerta de CPU/Disk I/O: las estadísticas
agregadas consultadas no identifican una consulta de Auth que lo cause. Los
registros recientes del panel Auth no estaban disponibles durante la revisión.

Las pruebas automatizadas de los mensajes de error se ejecutan con:

```bash
npm run test:auth
```

## SMTP personalizado pendiente

La confirmacion por correo sigue habilitada. No se configuro un proveedor SMTP ni se modifico el limite: el registro real con un correo nuevo y su atribucion `?ref=tiktok` quedan pendientes hasta que haya un remitente SMTP verificado y un buzon controlado para recibir el enlace. No se debe compartir ninguna clave SMTP por chat ni guardarla en Git.

Opciones gratuitas revisadas en la documentacion publica:

| Proveedor | Plan publicado | Requisitos y observaciones |
| --- | --- | --- |
| Resend | 3.000 correos al mes y maximo 100 al dia en Free | SMTP compatible; exige un dominio verificado. El plan Free publica hasta 3 dominios. SMTP: `smtp.resend.com`, puerto `465` (TLS implicito) o `587` (STARTTLS), usuario `resend` y una API key de Resend como contrasena SMTP. |
| Brevo | Ofrece plan Free; comprobar el cupo vigente en su panel antes de elegir | Exige autenticar el dominio y crear un remitente. SMTP: `smtp-relay.brevo.com`, usuario SMTP propio y una clave SMTP (no la API key general). |
| SMTP2GO | Hasta 1.000 correos al mes en Free | El alta exige correo de trabajo, no Gmail/Yahoo. Verificar los requisitos actuales de dominio/remitente antes de adoptarlo. |

Configuracion necesaria, sin desactivar confirmacion:

1. El titular debe disponer de un dominio propio y acceso a sus DNS. Crear una cuenta con el proveedor elegido y verificar el dominio/remitente mediante los registros SPF y DKIM que indique el proveedor; publicar DMARC cuando sea posible.
2. Elegir un remitente dedicado, por ejemplo `no-reply@auth.<dominio-propio>`, separado del correo de marketing.
3. En Supabase, abrir **Authentication > Emails > SMTP Settings**, habilitar el SMTP personalizado e introducir remitente, host, puerto, usuario y clave SMTP. Con Resend, usar los valores de la tabla. Guardar la clave solo en este panel.
4. Mantener la confirmacion de correo habilitada (`mailer_autoconfirm = false`). Supabase documenta un limite inicial de 30 correos por hora despues de activar SMTP personalizado; el limite del proveedor tambien aplica.
5. Probar con un buzon bajo control del equipo: registro con `?ref=tiktok`, entrega del mensaje, confirmacion, inicio de sesion y lectura de origen/fechas en `hito3_eventos_conversion`. No usar cuentas `example.invalid` para comprobar entregabilidad.

Fuentes oficiales consultadas:

- [Supabase: Custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp)
- [Resend: SMTP](https://resend.com/docs/send-with-smtp) y [planes](https://resend.com/pricing)
- [Brevo: SMTP transaccional](https://help.brevo.com/hc/en-us/articles/7924908994450-Send-transactional-emails-using-Brevo-SMTP) y [planes](https://www.brevo.com/pricing/)
- [SMTP2GO: planes](https://www.smtp2go.com/pricing/)

## Solicitudes de barberias

La migracion `006_solicitudes_barberia.sql` crea:

- `public.hito3_solicitudes_barberia`;
- RLS para que cada usuario autenticado solo pueda crear y leer sus propias solicitudes;
- una solicitud pendiente unica por usuario;
- una RPC `hito3_solicitar_barberia(nombre, ubicacion, descripcion)`.

La interfaz permite registrar una solicitud desde una cuenta autenticada. La solicitud comienza en estado `pendiente` y no modifica roles ni vincula `barberias.usuario_id`.

## Aprobacion administrativa

La aprobacion es exclusivamente administrativa y manual desde Supabase; no existe una accion publica que otorgue roles. Flujo verificado con una cuenta sintetica independiente:

1. Abrir la solicitud pendiente en `public.hito3_solicitudes_barberia` desde una sesion administrativa de Supabase. Las politicas RLS limitan la lectura de la interfaz a la solicitud propia.
2. Verificar que el usuario Auth y el correo controlado por la barberia correspondan a `usuario_id`; comprobar que la cuenta no tenga ya una barberia vinculada.
3. Comprobar que no exista ya una fila de catalogo para la misma barberia. No duplicar el catalogo.
4. Si el trigger creo un perfil cliente para la cuenta, eliminarlo solo si se verifica que no tiene disenos asociados. No borrar ni reasignar perfiles con datos.
5. Insertar o reutilizar la fila de catalogo verificada en `public.barberias` y asignar `usuario_id` al UUID Auth comprobado.
6. Cambiar la solicitud a `aprobada` y asignar `resuelta_en`. Registrar `resuelta_por` unicamente si se dispone de un UUID Auth valido para la persona administradora; no inventar este valor.
7. Recargar la aplicacion con esa cuenta y confirmar que su perfil aparece como barberia y que solo ve las solicitudes de esa barberia.
8. Para rechazar, cambiar solo el estado a `rechazada` y registrar la fecha de resolucion; no crear ni modificar una fila de `barberias`.

La tabla de solicitudes no concede permisos de escritura al usuario autenticado: solo permite insertar su propia solicitud pendiente y consultar sus propias solicitudes. La RPC `hito3_responder_envio` comprueba que la cuenta autenticada sea propietaria de la barberia. Las modificaciones administrativas se hicieron desde SQL Editor de Supabase y no se expone una credencial `service_role` al navegador.

El esquema permite `resuelta_por` nulo. La aprobacion de prueba se ejecuto con el rol administrativo `postgres` del SQL Editor, que no aporta un UUID de usuario Auth; por ello `resuelta_por` quedo nulo. Para auditoria atribuible, primero debe definirse una identidad administrativa Auth y un procedimiento que verifique ese actor, en vez de asignar un UUID arbitrario.

## Vinculos existentes

- Barberia El Patron, Manta: cuenta Auth confirmada y vinculada; no se modifico.
- Estilo Urbano, Portoviejo: cuenta QA Auth confirmada y vinculada a la fila existente, sin duplicar el catalogo.
- King Barber, Montecristi: cuenta QA Auth confirmada y vinculada a la fila existente, sin duplicar el catalogo.

Para vincular una barberia existente, primero buscar su fila de catalogo y su cuenta Auth verificada. No insertar una segunda fila. Comprobar que `barberias.usuario_id` este vacio o ya contenga el UUID esperado, y revisar si la cuenta tiene perfil cliente o disenos; si el perfil tiene datos, detenerse y resolver el conflicto sin borrarlos. Solo entonces asignar el UUID Auth a la fila existente mediante una operacion administrativa acotada y volver a iniciar sesion para comprobar el rol. El Patron permanece sin cambios.

Las credenciales de QA no se guardan en este documento ni en el repositorio. Se proporcionaron al solicitante en privado.

## Validacion de produccion

- Inicio de sesion de Estilo Urbano y King Barber: HTTP 200 en Supabase Auth; ambos perfiles se mostraron como `barberia`.
- Estilo Urbano vio sus dos solicitudes reales. King Barber no mostro solicitudes ni disenos ajenos; su panel indico que no tenia solicitudes. La revision de politicas RLS confirmo que la lectura y las respuestas se limitan a la barberia propietaria.
- Solicitud nueva desde una cuenta sintetica independiente: RPC `hito3_solicitar_barberia` respondio HTTP 200 y la interfaz la mostro como `pendiente`. Se aprobo desde SQL administrativo, se vinculo el registro de catalogo y, al recargar, la cuenta paso a mostrarse como barberia. El perfil cliente de prueba estaba vacio y se elimino antes de la vinculacion.
- Se eliminaron despues la cuenta Auth sintetica, su solicitud y la fila de barberia de prueba; no se dejaron filas QA en el catalogo ni solicitudes de prueba. Las cuentas QA de Estilo Urbano y King Barber se conservaron.
- No se completo un registro de cliente con correo real ni se verifico confirmacion/atribucion `?ref=tiktok`: el SMTP predeterminado sigue limitado a direcciones autorizadas y 2 correos por hora. La validacion queda pendiente de la configuracion SMTP y de un buzon controlado. La alerta de CPU de Supabase sigue visible; no se hicieron pruebas de carga ni cambios de plan.

Las pruebas automatizadas de mensajes de autenticacion se ejecutan con:

```bash
npm run test:auth
```

## Prueba de aislamiento y limpieza sintetica

El 7 de diciembre de 2026 se completo en produccion una segunda prueba con identidades sinteticas independientes:

- La solicitud de una barberia sintetica paso de `pendiente` a `aprobada`; despues de iniciar sesion, la aplicacion mostro el rol `barberia` y un panel inicialmente vacio.
- Un cliente sintetico guardo y finalizo un diseno y lo envio desde la aplicacion. El panel de esa barberia recibio el envio con estado `Recibido`.
- En SQL Editor, bajo el rol `authenticated` y con el UUID de la barberia de prueba en el claim `request.jwt.claim.sub`, RLS devolvio el envio propio y oculto el envio de El Patron.
- La RPC `hito3_responder_envio` devolvio `Aceptado` para el envio propio y rechazo con `insufficient_privilege` el intento sobre el envio ajeno. La respuesta propia se ejecuto dentro de un bloque de prueba que la revirtio; el estado persistido siguio siendo `Recibido`. El envio ajeno permanecio `Aceptado`.
- Se retiraron unicamente el envio, diseno, perfil cliente, solicitud aprobada y fila de catalogo sinteticos. La comprobacion posterior encontro cero filas de prueba y exactamente tres barberias en el catalogo. No se modificaron las cuentas existentes ni sus disenos/envios.
- Las dos identidades Auth sinteticas no se borraron; quedaron sin fila de barberia, perfil cliente, diseno ni envio asignado. No se conservaron sus contrasenas. No se modificaron registros de conversion.
- La cuenta historica asociada a `Barbería QA Prueba` sigue con solicitud `pendiente`, cero vinculos de barberia, 15 disenos y 5 envios. Se verifico despues de la limpieza y no se modifico.

Esta verificacion de la RPC se hizo en SQL Editor con el claim de la identidad sintetica; no sustituye una comprobacion visual de la respuesta en la sesion del navegador. La respuesta de lectura propia/ajena se comprobo bajo el rol `authenticated`.

## Visibilidad local, panel de barberia y claves

- Los flujos locales de demostracion en `Enviar diseño` y `Panel de barberia` se muestran solo cuando Auth termina de cargar y no existe una sesion autenticada. Sus datos y el almacenamiento local/offline no se borran ni se modifican.
- Con un perfil validado de barberia, el encabezado del panel identifica el nombre de la barberia tomado de su perfil Supabase.
- La consulta `obtenerEnviosBarberia` se ejecuta con el cliente autenticado y sigue protegida por la politica RLS `Hito3 envios lectura autorizada`; `hito3_barberia_ve_envio` limita filas a `barberias.usuario_id = auth.uid()`. La RPC `hito3_responder_envio` vuelve a comprobar la propiedad antes de aceptar o rechazar, y solo concede ejecucion al rol `authenticated`. La prueba de lectura y respuesta propia/ajena de la seccion anterior es la evidencia manual existente; esta actualizacion no cambio ni volvio a ejecutar SQL o politicas.
- El responsable del proyecto confirmo manualmente el acceso correcto a Barberia El Patron (Manta), King Barber (Montecristi) y Estilo Urbano (Portoviejo). Las cuentas existentes se mantuvieron intactas y no se guardaron contrasenas. Esta intervencion actualizo la interfaz, pero no repitio inicios de sesion con esas cuentas.
- Auditoria de dependencias de claves, sin leer ni imprimir valores: el cliente web consume `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`; Render declara esas variables, no una clave administrativa. La Edge Function del asistente usa `SUPABASE_URL` y `SUPABASE_ANON_KEY` o `SUPABASE_PUBLISHABLE_KEY`, no `SUPABASE_SERVICE_ROLE_KEY`. Los nombres de variables de `.env.local` tambien se revisaron sin mostrar sus valores y no incluyen una clave `service_role`.
- No se encontro dependencia del codigo ni de `render.yaml` en una clave Supabase `service_role`/secret. Si esa es la clave expuesta, su revocacion no requiere sustituirla en esta aplicacion; antes de revocarla, el administrador debe revisar cualquier integracion externa no versionada que no forme parte de este repositorio. Los valores secretos no se consultaron ni se incluyeron en Git.

## Evidencias revisadas

- `./red_social/embudo-conversion-registro-anonimizada.png` y `./red_social/embudo-conversion-cupon-anonimizada.png` son recortes de las capturas reales; excluyen las columnas de identificadores y conservan origen/fechas y fecha/cupon.
- `./capturas/pwa-instalada.png` muestra el dialogo real de instalacion y `./capturas/pwa-instalada-parte-2.png` la aplicacion instalada.
- `./capturas/lector-pantalla-error.png` muestra un mensaje visual de validacion. No demuestra que un lector de pantalla lo haya anunciado; esa captura de anuncio accesible sigue pendiente.
- Las capturas locales de aprobacion/panel/envio sinteticos estaban en blanco y no se incluyen como evidencia. La captura del envio que muestra el nombre `Carlos` tampoco se publica. Los resultados de la prueba de aislamiento se documentan arriba, sin exponer identificadores de produccion.
