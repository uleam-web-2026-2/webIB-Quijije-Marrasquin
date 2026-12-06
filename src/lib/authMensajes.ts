export function explicarErrorAutenticacion(error: Error): string {
  const detalle = error as Error & { status?: number; code?: string };
  const codigo = detalle.code?.toLowerCase() ?? '';
  const mensaje = detalle.message.toLowerCase();

  if (
    detalle.status === 429 ||
    codigo === 'over_request_rate_limit' ||
    mensaje.includes('rate limit') ||
    mensaje.includes('too many requests')
  ) {
    return 'Se recibieron demasiadas solicitudes de autenticación. Espera unos minutos e inténtalo nuevamente.';
  }
  if (
    mensaje.includes('email not confirmed') ||
    mensaje.includes('email_not_confirmed')
  ) {
    return 'Confirma tu correo mediante el enlace recibido antes de iniciar sesión.';
  }
  if (
    mensaje.includes('invalid login credentials') ||
    codigo === 'invalid_credentials'
  ) {
    return 'El correo o la contraseña no son correctos.';
  }
  if (
    mensaje.includes('user already registered') ||
    codigo === 'user_already_exists'
  ) {
    return 'Ya existe una cuenta con este correo. Inicia sesión o recupera la contraseña.';
  }
  if (
    mensaje.includes('weak password') ||
    codigo === 'weak_password'
  ) {
    return 'La contraseña no cumple los requisitos de seguridad. Usa al menos 6 caracteres.';
  }
  if (
    mensaje.includes('unable to validate email') ||
    mensaje.includes('invalid email') ||
    codigo === 'validation_failed'
  ) {
    return 'El correo electrónico no tiene un formato válido.';
  }
  if (
    mensaje.includes('failed to fetch') ||
    mensaje.includes('network') ||
    mensaje.includes('fetch')
  ) {
    return 'No se pudo contactar al servicio de autenticación. Comprueba tu conexión e inténtalo nuevamente.';
  }
  if (
    mensaje.includes('email rate limit exceeded') ||
    mensaje.includes('email address rate limit')
  ) {
    return 'El servicio alcanzó su límite temporal de correos. Espera antes de solicitar otro enlace.';
  }

  return `No se pudo completar la autenticación: ${detalle.message}`;
}
