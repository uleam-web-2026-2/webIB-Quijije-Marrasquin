BEGIN;

-- Corte Ideal — Hito 3, migración incremental 005.
-- Registra atribución y primera conversión confirmada con BIENVENIDA10.
-- Requiere 001/002/003/004 aplicadas. No modifica filas de pago existentes.

DO $preflight$
DECLARE
  columnas_faltantes TEXT;
BEGIN
  IF to_regclass('public.clientes') IS NULL
    OR to_regclass('public.disenos_corte') IS NULL
    OR to_regclass('public.envios_diseno') IS NULL
  THEN
    RAISE EXCEPTION
      'Faltan tablas de Hito 3. No se modificó ninguna tabla.';
  END IF;

  SELECT string_agg(requerida.tabla || '.' || requerida.columna, ', ')
    INTO columnas_faltantes
  FROM (VALUES
    ('clientes', 'id_cliente'),
    ('clientes', 'usuario_id'),
    ('disenos_corte', 'id_diseno'),
    ('disenos_corte', 'id_cliente'),
    ('envios_diseno', 'id_envio'),
    ('envios_diseno', 'id_diseno'),
    ('envios_diseno', 'estado_envio'),
    ('envios_diseno', 'costo_servicio'),
    ('envios_diseno', 'estado_pago'),
    ('envios_diseno', 'monto_pagado'),
    ('envios_diseno', 'cupon_aplicado'),
    ('envios_diseno', 'referencia_pago')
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
      'Faltan columnas requeridas (%). No se modificó ninguna tabla.',
      columnas_faltantes;
  END IF;

  IF to_regprocedure('public.hito3_confirmar_pago_simulado(uuid,uuid,text)') IS NULL THEN
    RAISE EXCEPTION
      'No se encontró la RPC de pago simulado esperada. Revise las migraciones anteriores.';
  END IF;
END
$preflight$;

CREATE TABLE IF NOT EXISTS public.hito3_eventos_conversion (
  usuario_id UUID PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  origen TEXT NOT NULL DEFAULT 'no_disponible'
    CHECK (origen IN ('tiktok', 'prueba', 'directo', 'otro', 'no_disponible')),
  fecha_llegada TIMESTAMPTZ,
  fecha_registro TIMESTAMPTZ NOT NULL,
  fecha_operacion_cupon TIMESTAMPTZ,
  codigo_cupon TEXT
    CHECK (codigo_cupon IS NULL OR codigo_cupon = 'BIENVENIDA10'),
  id_envio UUID UNIQUE REFERENCES public.envios_diseno (id_envio) ON DELETE SET NULL,
  CONSTRAINT hito3_conversion_cupon_fecha_consistente CHECK (
    (fecha_operacion_cupon IS NULL AND codigo_cupon IS NULL)
    OR
    (fecha_operacion_cupon IS NOT NULL AND codigo_cupon = 'BIENVENIDA10')
  ),
  CONSTRAINT hito3_conversion_envio_fecha_consistente CHECK (
    id_envio IS NULL OR fecha_operacion_cupon IS NOT NULL
  )
);

COMMENT ON TABLE public.hito3_eventos_conversion IS
  'Una fila por usuario para atribución, llegada, registro y primera operación confirmada con BIENVENIDA10.';
COMMENT ON COLUMN public.hito3_eventos_conversion.fecha_llegada IS
  'Fecha de la primera llegada atribuida disponible; NULL cuando el dato histórico no existe.';
COMMENT ON COLUMN public.hito3_eventos_conversion.fecha_operacion_cupon IS
  'Instante de la primera transición confirmada a Pagado con BIENVENIDA10.';

ALTER TABLE public.hito3_eventos_conversion ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.hito3_eventos_conversion FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.hito3_eventos_conversion TO authenticated;

DROP POLICY IF EXISTS hito3_eventos_conversion_select_own
  ON public.hito3_eventos_conversion;
CREATE POLICY hito3_eventos_conversion_select_own
  ON public.hito3_eventos_conversion
  FOR SELECT TO authenticated
  USING (usuario_id = (SELECT auth.uid()));

-- Existing accounts have a real registration timestamp, but no inferred
-- arrival source or conversion timestamp is fabricated for historical data.
INSERT INTO public.hito3_eventos_conversion (
  usuario_id,
  origen,
  fecha_llegada,
  fecha_registro
)
SELECT
  usuario.id,
  'no_disponible',
  NULL,
  usuario.created_at
FROM auth.users AS usuario
ON CONFLICT (usuario_id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.hito3_registrar_atribucion_usuario()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  origen_validado TEXT;
  fecha_llegada_validada TIMESTAMPTZ;
  fecha_llegada_texto TEXT;
BEGIN
  origen_validado := lower(
    coalesce(nullif(btrim(NEW.raw_user_meta_data ->> 'hito3_origen'), ''), 'no_disponible')
  );
  IF origen_validado NOT IN ('tiktok', 'prueba', 'directo', 'otro', 'no_disponible') THEN
    origen_validado := 'otro';
  END IF;

  fecha_llegada_texto := nullif(NEW.raw_user_meta_data ->> 'hito3_fecha_llegada', '');
  IF fecha_llegada_texto IS NOT NULL THEN
    BEGIN
      fecha_llegada_validada := fecha_llegada_texto::timestamptz;
    EXCEPTION
      WHEN invalid_datetime_format OR datetime_field_overflow THEN
        fecha_llegada_validada := NULL;
    END;
  END IF;

  IF fecha_llegada_validada > NEW.created_at + interval '5 minutes' THEN
    fecha_llegada_validada := NULL;
  END IF;

  INSERT INTO public.hito3_eventos_conversion (
    usuario_id,
    origen,
    fecha_llegada,
    fecha_registro
  )
  VALUES (
    NEW.id,
    origen_validado,
    fecha_llegada_validada,
    NEW.created_at
  )
  ON CONFLICT (usuario_id) DO NOTHING;

  RETURN NEW;
END
$function$;

CREATE OR REPLACE FUNCTION public.hito3_registrar_conversion_pago_cupon()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  usuario_propietario UUID;
  fecha_registro_usuario TIMESTAMPTZ;
BEGIN
  IF OLD.estado_pago IS NOT DISTINCT FROM NEW.estado_pago
    OR NEW.estado_pago IS DISTINCT FROM 'Pagado'
    OR NEW.estado_envio IS DISTINCT FROM 'Aceptado'
    OR NEW.cupon_aplicado IS DISTINCT FROM 'BIENVENIDA10'
    OR NEW.referencia_pago IS NULL
    OR NEW.costo_servicio IS NULL
    OR NEW.costo_servicio <= 0
    OR NEW.monto_pagado IS DISTINCT FROM round(NEW.costo_servicio * 0.90, 2)
  THEN
    RETURN NEW;
  END IF;

  SELECT cliente.usuario_id, usuario.created_at
    INTO usuario_propietario, fecha_registro_usuario
  FROM public.disenos_corte AS diseno
  JOIN public.clientes AS cliente
    ON cliente.id_cliente = diseno.id_cliente
  JOIN auth.users AS usuario
    ON usuario.id = cliente.usuario_id
  WHERE diseno.id_diseno = NEW.id_diseno;

  IF usuario_propietario IS NULL OR fecha_registro_usuario IS NULL THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.hito3_eventos_conversion (
    usuario_id,
    origen,
    fecha_llegada,
    fecha_registro,
    fecha_operacion_cupon,
    codigo_cupon,
    id_envio
  )
  VALUES (
    usuario_propietario,
    'no_disponible',
    NULL,
    fecha_registro_usuario,
    transaction_timestamp(),
    'BIENVENIDA10',
    NEW.id_envio
  )
  ON CONFLICT (usuario_id) DO UPDATE
  SET fecha_operacion_cupon = EXCLUDED.fecha_operacion_cupon,
      codigo_cupon = EXCLUDED.codigo_cupon,
      id_envio = EXCLUDED.id_envio
  WHERE public.hito3_eventos_conversion.fecha_operacion_cupon IS NULL;

  RETURN NEW;
END
$function$;

REVOKE ALL ON FUNCTION public.hito3_registrar_atribucion_usuario()
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.hito3_registrar_conversion_pago_cupon()
  FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS hito3_registrar_atribucion_usuario
  ON auth.users;
CREATE TRIGGER hito3_registrar_atribucion_usuario
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.hito3_registrar_atribucion_usuario();

DROP TRIGGER IF EXISTS hito3_registrar_conversion_pago_cupon
  ON public.envios_diseno;
CREATE TRIGGER hito3_registrar_conversion_pago_cupon
  AFTER UPDATE OF estado_pago, monto_pagado, cupon_aplicado, referencia_pago
  ON public.envios_diseno
  FOR EACH ROW
  WHEN (OLD.estado_pago IS DISTINCT FROM NEW.estado_pago)
  EXECUTE FUNCTION public.hito3_registrar_conversion_pago_cupon();

NOTIFY pgrst, 'reload schema';

COMMIT;
