BEGIN;

-- Corrige SQLSTATE 42702 en las RPC de envio y respuesta del envio.
-- Requiere 001_roles_diseno_envios.sql, 002_sincronizacion_offline.sql
-- y 003_pago_simulado.sql ya aplicadas.
-- No modifica tablas, datos ni politicas RLS.

DO $preflight$
BEGIN
  IF to_regprocedure('public.hito3_enviar_diseno_a_barberia(uuid,uuid)') IS NULL THEN
    RAISE EXCEPTION
      'No existe hito3_enviar_diseno_a_barberia(uuid,uuid); no se aplico la correccion.';
  END IF;

  IF to_regprocedure('public.hito3_responder_envio(uuid,text)') IS NULL THEN
    RAISE EXCEPTION
      'No existe hito3_responder_envio(uuid,text); no se aplico la correccion.';
  END IF;
END
$preflight$;

CREATE OR REPLACE FUNCTION public.hito3_enviar_diseno_a_barberia(
  p_id_diseno UUID,
  p_id_barberia UUID
)
RETURNS SETOF public.envios_diseno
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_usuario_id UUID := auth.uid();
  diseno public.disenos_corte;
  cliente_nombre TEXT;
  envio public.envios_diseno;
BEGIN
  IF v_usuario_id IS NULL THEN
    RAISE EXCEPTION 'Se requiere una sesión autenticada.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT d.*
    INTO diseno
  FROM public.disenos_corte AS d
  JOIN public.clientes AS c ON c.id_cliente = d.id_cliente
  WHERE d.id_diseno = p_id_diseno
    AND c.usuario_id = v_usuario_id
  FOR UPDATE OF d, c;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'El diseño no existe o no pertenece a esta cuenta.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT c.nombre
    INTO cliente_nombre
  FROM public.clientes AS c
  WHERE c.id_cliente = diseno.id_cliente
    AND c.usuario_id = v_usuario_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'El perfil cliente no está disponible para esta cuenta.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF diseno.estado_diseno <> 'Finalizado' THEN
    RAISE EXCEPTION 'Solo se pueden enviar diseños Finalizados.'
      USING ERRCODE = 'check_violation';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.barberias AS b WHERE b.id_barberia = p_id_barberia
  ) THEN
    RAISE EXCEPTION 'La barbería seleccionada no está disponible.'
      USING ERRCODE = 'foreign_key_violation';
  END IF;

  INSERT INTO public.envios_diseno (
    id_diseno,
    id_barberia,
    estado_envio,
    copia_diseno
  )
  VALUES (
    diseno.id_diseno,
    p_id_barberia,
    'Recibido',
    jsonb_build_object(
      'cliente', cliente_nombre,
      'nombre_diseno', diseno.nombre_diseno,
      'id_estilo', diseno.id_estilo,
      'tipo_degradado', diseno.tipo_degradado,
      'longitud_superior', diseno.longitud_superior,
      'textura', diseno.textura,
      'diseno_lateral', diseno.diseno_lateral,
      'terminacion_nuca', diseno.terminacion_nuca,
      'estilo_barba', diseno.estilo_barba,
      'observaciones', diseno.observaciones
    )
  )
  ON CONFLICT (id_diseno, id_barberia) DO NOTHING
  RETURNING * INTO envio;

  IF NOT FOUND THEN
    SELECT e.* INTO envio
    FROM public.envios_diseno AS e
    WHERE e.id_diseno = p_id_diseno
      AND e.id_barberia = p_id_barberia;
  END IF;

  RETURN NEXT envio;
  RETURN;
END
$function$;

CREATE OR REPLACE FUNCTION public.hito3_responder_envio(
  p_id_envio UUID,
  p_decision TEXT
)
RETURNS SETOF public.envios_diseno
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_usuario_id UUID := auth.uid();
  envio public.envios_diseno;
  costo_configurado NUMERIC(10, 2);
BEGIN
  IF v_usuario_id IS NULL THEN
    RAISE EXCEPTION 'Se requiere una sesión autenticada.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF p_decision IS NULL OR p_decision NOT IN ('Aceptado', 'Rechazado') THEN
    RAISE EXCEPTION 'La decisión debe ser Aceptado o Rechazado.'
      USING ERRCODE = 'check_violation';
  END IF;

  SELECT e.*
    INTO envio
  FROM public.envios_diseno AS e
  JOIN public.barberias AS b ON b.id_barberia = e.id_barberia
  WHERE e.id_envio = p_id_envio
    AND b.usuario_id = v_usuario_id
  FOR UPDATE OF e, b;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'La solicitud no existe o no pertenece a esta barbería.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT b.costo_servicio
    INTO costo_configurado
  FROM public.barberias AS b
  WHERE b.id_barberia = envio.id_barberia
    AND b.usuario_id = v_usuario_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'La barbería ya no está disponible para esta cuenta.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF envio.estado_envio = p_decision THEN
    RETURN NEXT envio;
    RETURN;
  END IF;

  IF envio.estado_envio <> 'Recibido' THEN
    RAISE EXCEPTION 'La solicitud ya fue respondida y no puede cambiarse.'
      USING ERRCODE = 'check_violation';
  END IF;

  UPDATE public.envios_diseno AS e
  SET estado_envio = p_decision,
      respuesta = CASE p_decision
        WHEN 'Aceptado' THEN 'Hemos recibido tu diseño y vamos a realizarlo.'
        ELSE 'Hemos recibido tu diseño, pero no podemos realizarlo.'
      END,
      costo_servicio = CASE
        WHEN p_decision = 'Aceptado' THEN costo_configurado
        ELSE NULL
      END
  WHERE e.id_envio = p_id_envio
  RETURNING e.* INTO envio;

  RETURN NEXT envio;
  RETURN;
END
$function$;

REVOKE ALL ON FUNCTION public.hito3_enviar_diseno_a_barberia(UUID, UUID)
  FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.hito3_responder_envio(UUID, TEXT)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.hito3_enviar_diseno_a_barberia(UUID, UUID)
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.hito3_responder_envio(UUID, TEXT)
  TO authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
