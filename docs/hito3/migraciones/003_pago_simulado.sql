BEGIN;

-- Corte Ideal — Hito 3, migración incremental 003.
-- Preparada para el SQL Editor; no se ha ejecutado remotamente.
-- Requiere 001_roles_diseno_envios.sql y 002_sincronizacion_offline.sql.
-- No procesa dinero: registra solamente el resultado de una simulación.

DO $preflight$
DECLARE
  columnas_faltantes TEXT;
BEGIN
  IF to_regclass('public.envios_diseno') IS NULL
    OR to_regclass('public.disenos_corte') IS NULL
    OR to_regclass('public.clientes') IS NULL
    OR to_regclass('public.barberias') IS NULL
  THEN
    RAISE EXCEPTION
      'Falta una tabla requerida por las migraciones previas. No se modificó ninguna tabla.';
  END IF;

  SELECT string_agg(requerida.columna, ', ')
    INTO columnas_faltantes
  FROM (VALUES
    ('envios_diseno', 'id_envio'),
    ('envios_diseno', 'id_diseno'),
    ('envios_diseno', 'id_barberia'),
    ('envios_diseno', 'estado_envio'),
    ('envios_diseno', 'costo_servicio'),
    ('envios_diseno', 'estado_pago'),
    ('disenos_corte', 'id_diseno'),
    ('disenos_corte', 'id_cliente'),
    ('clientes', 'id_cliente'),
    ('clientes', 'usuario_id'),
    ('barberias', 'usuario_id')
  ) AS requerida(tabla, columna)
  WHERE NOT EXISTS (
    SELECT 1
    FROM information_schema.columns AS existente
    WHERE existente.table_schema = 'public'
      AND existente.table_name = requerida.tabla
      AND existente.column_name = requerida.columna
  );

  IF columnas_faltantes IS NOT NULL THEN
    RAISE EXCEPTION
      'Faltan columnas de las migraciones 001/002 (%). No se modificó ninguna tabla.',
      columnas_faltantes;
  END IF;

  IF to_regprocedure('public.hito3_enviar_diseno_a_barberia(uuid,uuid)') IS NULL
    OR to_regprocedure('public.hito3_responder_envio(uuid,text)') IS NULL
    OR to_regprocedure('public.hito3_sincronizar_diseno(uuid,uuid,uuid,text,timestamptz,jsonb)') IS NULL
  THEN
    RAISE EXCEPTION
      'No se encontraron las RPC esperadas de las migraciones 001 y 002. Revise el despliegue antes de continuar.';
  END IF;
END
$preflight$;

ALTER TABLE public.envios_diseno
  ADD COLUMN IF NOT EXISTS monto_pagado NUMERIC(10, 2),
  ADD COLUMN IF NOT EXISTS cupon_aplicado TEXT,
  ADD COLUMN IF NOT EXISTS referencia_pago UUID;

DO $validacion_datos$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.envios_diseno
    WHERE estado_pago = 'Pagado'
      AND (
        monto_pagado IS NULL
        OR monto_pagado <= 0
        OR referencia_pago IS NULL
        OR (cupon_aplicado IS NOT NULL AND cupon_aplicado <> 'BIENVENIDA10')
      )
  ) OR EXISTS (
    SELECT 1
    FROM public.envios_diseno
    WHERE estado_pago = 'Pendiente'
      AND (
        monto_pagado IS NOT NULL
        OR cupon_aplicado IS NOT NULL
        OR referencia_pago IS NOT NULL
      )
  ) THEN
    RAISE EXCEPTION
      'Hay envíos con estado de pago incompatible con los campos de la migración. Revise las filas manualmente; no se modificaron ni eliminaron datos.';
  END IF;

  IF EXISTS (
    SELECT referencia_pago
    FROM public.envios_diseno
    WHERE referencia_pago IS NOT NULL
    GROUP BY referencia_pago
    HAVING pg_catalog.count(*) > 1
  ) THEN
    RAISE EXCEPTION
      'Hay referencias de pago repetidas. Revise los registros manualmente; no se eliminaron filas.';
  END IF;
END
$validacion_datos$;

DO $restricciones$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_catalog.pg_constraint
    WHERE conrelid = 'public.envios_diseno'::regclass
      AND conname = 'hito3_envios_pago_consistente'
  ) THEN
    ALTER TABLE public.envios_diseno
      ADD CONSTRAINT hito3_envios_pago_consistente
      CHECK (
        (
          estado_pago = 'Pendiente'
          AND monto_pagado IS NULL
          AND cupon_aplicado IS NULL
          AND referencia_pago IS NULL
        )
        OR
        (
          estado_pago = 'Pagado'
          AND monto_pagado IS NOT NULL
          AND monto_pagado > 0
          AND referencia_pago IS NOT NULL
          AND (
            cupon_aplicado IS NULL
            OR cupon_aplicado = 'BIENVENIDA10'
          )
        )
      );
  END IF;
END
$restricciones$;

CREATE UNIQUE INDEX IF NOT EXISTS hito3_envios_referencia_pago_uidx
  ON public.envios_diseno (referencia_pago)
  WHERE referencia_pago IS NOT NULL;

COMMENT ON COLUMN public.envios_diseno.monto_pagado IS
  'Total final registrado por la simulación; el valor se calcula en la RPC, nunca se acepta del navegador.';
COMMENT ON COLUMN public.envios_diseno.cupon_aplicado IS
  'Cupón aplicado por la RPC (actualmente BIENVENIDA10) o NULL.';
COMMENT ON COLUMN public.envios_diseno.referencia_pago IS
  'UUID idempotente de una simulación; no es una referencia de un cobro real.';

CREATE OR REPLACE FUNCTION public.hito3_confirmar_pago_simulado(
  p_id_envio UUID,
  p_referencia_pago UUID,
  p_cupon TEXT
)
RETURNS SETOF public.envios_diseno
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  usuario_actual UUID := auth.uid();
  cliente_actual UUID;
  envio_actual public.envios_diseno;
  cupon_validado TEXT;
  total_calculado NUMERIC(10, 2);
BEGIN
  IF usuario_actual IS NULL THEN
    RAISE EXCEPTION 'Se requiere una sesión autenticada.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF p_id_envio IS NULL OR p_referencia_pago IS NULL THEN
    RAISE EXCEPTION 'El envío y la referencia de simulación son obligatorios.'
      USING ERRCODE = 'invalid_parameter_value';
  END IF;

  SELECT c.id_cliente
    INTO cliente_actual
  FROM public.clientes AS c
  WHERE c.usuario_id = usuario_actual
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'La cuenta no tiene un perfil cliente autorizado.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  PERFORM 1
  FROM public.barberias AS b
  WHERE b.usuario_id = usuario_actual
  FOR UPDATE;
  IF FOUND THEN
    RAISE EXCEPTION 'Una cuenta de barbería no puede confirmar pagos de clientes.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF p_cupon IS NOT NULL AND p_cupon <> 'BIENVENIDA10' THEN
    RAISE EXCEPTION 'El cupón indicado no es válido.'
      USING ERRCODE = 'check_violation';
  END IF;
  cupon_validado := p_cupon;

  SELECT e.*
    INTO envio_actual
  FROM public.envios_diseno AS e
  JOIN public.disenos_corte AS d
    ON d.id_diseno = e.id_diseno
  WHERE e.id_envio = p_id_envio
    AND d.id_cliente = cliente_actual
  FOR UPDATE OF e, d;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'El envío no existe o no pertenece a esta cuenta cliente.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF envio_actual.estado_envio <> 'Aceptado' THEN
    RAISE EXCEPTION 'Solo se puede simular el pago de un envío Aceptado.'
      USING ERRCODE = 'check_violation';
  END IF;

  IF envio_actual.costo_servicio IS NULL OR envio_actual.costo_servicio <= 0 THEN
    RAISE EXCEPTION 'El envío debe tener un costo mayor que cero.'
      USING ERRCODE = 'check_violation';
  END IF;

  total_calculado := CASE
    WHEN cupon_validado = 'BIENVENIDA10'
      THEN pg_catalog.round(envio_actual.costo_servicio * 0.90, 2)
    ELSE pg_catalog.round(envio_actual.costo_servicio, 2)
  END;

  IF envio_actual.estado_pago = 'Pagado' THEN
    IF envio_actual.referencia_pago = p_referencia_pago
      AND envio_actual.cupon_aplicado IS NOT DISTINCT FROM cupon_validado
      AND envio_actual.monto_pagado = total_calculado
    THEN
      RETURN NEXT envio_actual;
      RETURN;
    END IF;

    RAISE EXCEPTION 'Este envío ya tiene un pago simulado confirmado con otra referencia.'
      USING ERRCODE = 'unique_violation';
  END IF;

  IF envio_actual.estado_pago <> 'Pendiente' THEN
    RAISE EXCEPTION 'El estado de pago del envío no permite esta operación.'
      USING ERRCODE = 'check_violation';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.envios_diseno AS otro
    WHERE otro.referencia_pago = p_referencia_pago
      AND otro.id_envio <> p_id_envio
  ) THEN
    RAISE EXCEPTION 'La referencia de simulación ya fue utilizada.'
      USING ERRCODE = 'unique_violation';
  END IF;

  UPDATE public.envios_diseno AS e
  SET estado_pago = 'Pagado',
      monto_pagado = total_calculado,
      cupon_aplicado = cupon_validado,
      referencia_pago = p_referencia_pago
  WHERE e.id_envio = p_id_envio
  RETURNING e.* INTO envio_actual;

  RETURN NEXT envio_actual;
  RETURN;
END
$function$;

REVOKE ALL ON FUNCTION public.hito3_confirmar_pago_simulado(UUID, UUID, TEXT)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.hito3_confirmar_pago_simulado(UUID, UUID, TEXT)
  TO authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
