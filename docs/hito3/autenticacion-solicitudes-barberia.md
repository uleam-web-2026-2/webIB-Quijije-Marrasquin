# Autenticacion y solicitudes de barberia

## Estado real comprobado

- El registro de nuevas cuentas esta habilitado en Supabase.
- La confirmacion de correo esta habilitada.
- La URL del sitio es `https://corte-ideal.onrender.com`.
- Las redirecciones autorizadas incluyen `https://corte-ideal.onrender.com/` y las URLs locales de desarrollo.
- No hay SMTP personalizado habilitado.
- El limite visible de Auth es de 2 correos por hora con el proveedor predeterminado.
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

## Solicitudes de barberias

La migracion `006_solicitudes_barberia.sql` crea:

- `public.hito3_solicitudes_barberia`;
- RLS para que cada usuario autenticado solo pueda crear y leer sus propias solicitudes;
- una solicitud pendiente unica por usuario;
- una RPC `hito3_solicitar_barberia(nombre, ubicacion, descripcion)`.

La interfaz permite registrar una solicitud desde una cuenta autenticada. La solicitud comienza en estado `pendiente` y no modifica roles ni vincula `barberias.usuario_id`.

## Aprobacion administrativa

La aprobacion debe realizarse manualmente desde Supabase por una persona administradora:

1. Revisar la solicitud pendiente en `public.hito3_solicitudes_barberia`.
2. Verificar que el correo Auth indicado por `usuario_id` corresponda a la barberia solicitante.
3. Confirmar que la cuenta no tenga ya un perfil cliente o una barberia vinculada que genere conflicto.
4. Desvincular el perfil cliente solo si es necesario para convertir esa cuenta a barberia.
5. Aprobar la solicitud y actualizar `barberias.usuario_id` con el UUID verificado.
6. Marcar la solicitud como `aprobada`, con `resuelta_en` y `resuelta_por`.
7. Si se rechaza, marcarla como `rechazada` sin modificar `barberias.usuario_id`.

La vinculacion de cuentas existentes sigue realizandose por SQL administrativo, con UUID verificados. No existe un boton publico que otorgue roles, no hay acceso de una barberia a solicitudes ajenas y no se permite a un usuario actualizar o resolver su propia solicitud.

## Vinculos existentes

- Barberia El Patron: cuenta Auth vinculada y correo confirmado.
- Estilo Urbano: no tiene `usuario_id` vinculado.
- King Barber: no tiene `usuario_id` vinculado.
