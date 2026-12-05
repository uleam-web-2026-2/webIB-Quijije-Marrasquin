BEGIN;

-- Corte Ideal — Hito 3, migración incremental 002.
-- Requiere 001_roles_diseno_envios.sql aplicada y revisada.
-- Prepara una RPC idempotente para sincronizar un diseño por operación.
-- No ejecutar hasta comprobar el diagnóstico de solo lectura y validar el esquema.

DO $preflight$
BEGIN
  IF to_regclass('public.clientes') IS NULL
    OR to_regclass('public.disenos_corte') IS NULL
    OR to_regclass('public.hito3_offline_sync_ops') IS NOT NULL
       AND NOT EXISTS (
         SELECT 1
         FROM information_schema.columns
         WHERE table_schema = 'public'
           AND table_name = 'hito3_offline_sync_ops'
           AND column_name = 'request_payload'
       )
  THEN
    RAISE EXCEPTION
      'El esquema no cumple el preflight de sincronización offline; no se modificó ninguna tabla.';
  END IF;

  IF to_regprocedure('public.hito3_validar_diseno()') IS NULL THEN
    RAISE EXCEPTION
      'Falta el trigger de validación de 001_roles_diseno_envios.sql; aplique esa migración primero.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'disenos_corte'
      AND column_name = 'actualizado_en'
  ) THEN
    RAISE EXCEPTION 'Falta disenos_corte.actualizado_en; no se modificó ninguna tabla.';
  END IF;
END
$preflight$;

CREATE TABLE IF NOT EXISTS public.hito3_offline_sync_ops (
  id_operacion UUID PRIMARY KEY,
  usuario_id UUID NOT NULL REFERENCES auth.users (id),
  id_diseno UUID NOT NULL REFERENCES public.disenos_corte (id_diseno)
    DEFERRABLE INITIALLY DEFERRED,
  tipo_operacion TEXT NOT NULL
    CHECK (tipo_operacion IN ('crear', 'actualizar')),
  version_esperada TIMESTAMPTZ,
  request_payload JSONB NOT NULL
    CHECK (jsonb_typeof(request_payload) = 'object'),
  resultado_version TIMESTAMPTZ,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  CONSTRAINT hito3_offline_tipo_version CHECK (
    (tipo_operacion = 'crear' AND version_esperada IS NULL)
    OR (tipo_operacion = 'actualizar' AND version_esperada IS NOT NULL)
  )
);

ALTER TABLE public.hito3_offline_sync_ops ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hito3_offline_sync_ops FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.hito3_offline_sync_ops FROM PUBLIC, anon, authenticated;
REVOKE ALL PRIVILEGES (
  id_operacion,
  usuario_id,
  id_diseno,
  tipo_operacion,
  version_esperada,
  request_payload,
  resultado_version,
  creado_en
) ON TABLE public.hito3_offline_sync_ops FROM PUBLIC, anon, authenticated;
DROP POLICY IF EXISTS hito3_offline_sync_select_own
  ON public.hito3_offline_sync_ops;
DROP POLICY IF EXISTS hito3_offline_sync_insert_own
  ON public.hito3_offline_sync_ops;
DROP POLICY IF EXISTS hito3_offline_sync_update_own
  ON public.hito3_offline_sync_ops;
CREATE POLICY hito3_offline_sync_select_own
  ON public.hito3_offline_sync_ops
  FOR SELECT TO authenticated
  USING (usuario_id = (SELECT auth.uid()));
CREATE POLICY hito3_offline_sync_insert_own
  ON public.hito3_offline_sync_ops
  FOR INSERT TO authenticated
  WITH CHECK (usuario_id = (SELECT auth.uid()));
CREATE POLICY hito3_offline_sync_update_own
  ON public.hito3_offline_sync_ops
  FOR UPDATE TO authenticated
  USING (usuario_id = (SELECT auth.uid()))
  WITH CHECK (usuario_id = (SELECT auth.uid()));

CREATE INDEX IF NOT EXISTS hito3_offline_ops_usuario_creado_idx
  ON public.hito3_offline_sync_ops (usuario_id, creado_en);

-- Esta RPC es la única ruta de escritura cliente para la bitácora. Como la
-- función puede omitir RLS, mantiene las comprobaciones de identidad, rol,
-- propiedad y versión.
CREATE OR REPLACE FUNCTION public.hito3_sincronizar_diseno(
  p_usuario_id UUID,
  p_id_operacion UUID,
  p_id_diseno UUID,
  p_tipo_operacion TEXT,
  p_version_esperada TIMESTAMPTZ,
  p_datos JSONB
)
RETURNS SETOF public.disenos_corte
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  usuario_actual UUID := auth.uid();
  cliente_actual UUID;
  operacion_existente public.hito3_offline_sync_ops;
  diseno_actual public.disenos_corte;
  estado_siguiente TEXT;
  inserto_operacion BOOLEAN;
BEGIN
  IF usuario_actual IS NULL THEN
    RAISE EXCEPTION 'Se requiere una sesión autenticada.'
      USING ERRCODE = '28000';
  END IF;
  IF p_usuario_id IS DISTINCT FROM usuario_actual THEN
    RAISE EXCEPTION 'La sesión actual no corresponde al propietario de la operación.'
      USING ERRCODE = '42501';
  END IF;
  IF p_id_operacion IS NULL OR p_id_diseno IS NULL THEN
    RAISE EXCEPTION 'La operación y el diseño requieren identificadores.'
      USING ERRCODE = '22023';
  END IF;
  IF p_tipo_operacion NOT IN ('crear', 'actualizar') OR p_tipo_operacion IS NULL THEN
    RAISE EXCEPTION 'El tipo de operación no es válido.'
      USING ERRCODE = '22023';
  END IF;
  IF pg_catalog.jsonb_typeof(p_datos) IS DISTINCT FROM 'object'
    OR NOT (p_datos ?& ARRAY[
      'id_estilo',
      'nombre_diseno',
      'tipo_degradado',
      'longitud_superior',
      'textura',
      'diseno_lateral',
      'terminacion_nuca',
      'estilo_barba',
      'observaciones'
    ])
    OR p_datos - ARRAY[
      'id_estilo',
      'nombre_diseno',
      'tipo_degradado',
      'longitud_superior',
      'textura',
      'diseno_lateral',
      'terminacion_nuca',
      'estilo_barba',
      'observaciones'
    ] <> '{}'::jsonb
  THEN
    RAISE EXCEPTION 'Los datos del diseño no tienen el formato permitido.'
      USING ERRCODE = '22023';
  END IF;
  IF NULLIF(pg_catalog.btrim(coalesce(p_datos ->> 'nombre_diseno', '')), '') IS NULL
    OR EXISTS (
      SELECT 1
      FROM pg_catalog.jsonb_each(p_datos) AS campo(clave, valor)
      WHERE pg_catalog.jsonb_typeof(campo.valor) NOT IN ('string', 'null')
    )
  THEN
    RAISE EXCEPTION 'El nombre o los valores del diseño no son válidos.'
      USING ERRCODE = '22023';
  END IF;
  IF p_tipo_operacion = 'crear' AND p_version_esperada IS NOT NULL
    OR p_tipo_operacion = 'actualizar' AND p_version_esperada IS NULL
  THEN
    RAISE EXCEPTION 'La precondición de versión no coincide con el tipo de operación.'
      USING ERRCODE = '22023';
  END IF;

  SELECT c.id_cliente
    INTO cliente_actual
  FROM public.clientes AS c
  WHERE c.usuario_id = usuario_actual
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'La cuenta no tiene un perfil de cliente autorizado.'
      USING ERRCODE = '42501';
  END IF;

  PERFORM 1
  FROM public.barberias AS b
  WHERE b.usuario_id = usuario_actual
  FOR UPDATE;

  IF FOUND THEN
    RAISE EXCEPTION 'La cuenta debe tener únicamente el rol de cliente para sincronizar diseños.'
      USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.hito3_offline_sync_ops (
    id_operacion,
    usuario_id,
    id_diseno,
    tipo_operacion,
    version_esperada,
    request_payload
  )
  VALUES (
    p_id_operacion,
    usuario_actual,
    p_id_diseno,
    p_tipo_operacion,
    p_version_esperada,
    p_datos
  )
  ON CONFLICT (id_operacion) DO NOTHING;
  inserto_operacion := FOUND;

  IF NOT inserto_operacion THEN
    SELECT o.*
      INTO operacion_existente
    FROM public.hito3_offline_sync_ops AS o
    WHERE o.id_operacion = p_id_operacion
    FOR UPDATE;

    IF NOT FOUND
      OR operacion_existente.usuario_id <> usuario_actual
      OR operacion_existente.id_diseno <> p_id_diseno
      OR operacion_existente.tipo_operacion <> p_tipo_operacion
      OR operacion_existente.version_esperada IS DISTINCT FROM p_version_esperada
      OR operacion_existente.request_payload IS DISTINCT FROM p_datos
      OR operacion_existente.resultado_version IS NULL
    THEN
      RAISE EXCEPTION 'El identificador de operación ya fue usado con datos distintos.'
        USING ERRCODE = '22023';
    END IF;

    SELECT d.*
      INTO diseno_actual
    FROM public.disenos_corte AS d
    WHERE d.id_diseno = p_id_diseno
      AND d.id_cliente = cliente_actual
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'La operación ya fue aplicada, pero el diseño ya no está disponible.'
        USING ERRCODE = '40001';
    END IF;
    IF diseno_actual.actualizado_en IS DISTINCT FROM operacion_existente.resultado_version THEN
      RAISE EXCEPTION 'El diseño cambió después de la operación sincronizada.'
        USING ERRCODE = '40001';
    END IF;

    RETURN NEXT diseno_actual;
    RETURN;
  END IF;

  IF p_tipo_operacion = 'crear' THEN
    INSERT INTO public.disenos_corte (
      id_diseno,
      id_cliente,
      id_estilo,
      nombre_diseno,
      tipo_degradado,
      longitud_superior,
      textura,
      diseno_lateral,
      terminacion_nuca,
      estilo_barba,
      observaciones,
      estado_diseno
    )
    VALUES (
      p_id_diseno,
      cliente_actual,
      NULLIF(p_datos ->> 'id_estilo', '')::uuid,
      p_datos ->> 'nombre_diseno',
      NULLIF(p_datos ->> 'tipo_degradado', ''),
      NULLIF(p_datos ->> 'longitud_superior', ''),
      NULLIF(p_datos ->> 'textura', ''),
      NULLIF(p_datos ->> 'diseno_lateral', ''),
      NULLIF(p_datos ->> 'terminacion_nuca', ''),
      NULLIF(p_datos ->> 'estilo_barba', ''),
      NULLIF(p_datos ->> 'observaciones', ''),
      'Borrador'
    )
    RETURNING * INTO diseno_actual;
  ELSE
    SELECT d.*
      INTO diseno_actual
    FROM public.disenos_corte AS d
    WHERE d.id_diseno = p_id_diseno
      AND d.id_cliente = cliente_actual
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'El diseño no existe o no pertenece a esta cuenta.'
        USING ERRCODE = '42501';
    END IF;
    IF diseno_actual.actualizado_en IS DISTINCT FROM p_version_esperada
      OR diseno_actual.estado_diseno = 'Finalizado'
    THEN
      RAISE EXCEPTION 'El diseño cambió desde que se guardó localmente.'
        USING ERRCODE = '40001';
    END IF;

    estado_siguiente := CASE
      WHEN diseno_actual.estado_diseno = 'Borrador'
        AND NULLIF(pg_catalog.btrim(coalesce(p_datos ->> 'id_estilo', '')), '') IS NOT NULL
        AND NULLIF(pg_catalog.btrim(coalesce(p_datos ->> 'tipo_degradado', '')), '') IS NOT NULL
        AND NULLIF(pg_catalog.btrim(coalesce(p_datos ->> 'longitud_superior', '')), '') IS NOT NULL
        AND NULLIF(pg_catalog.btrim(coalesce(p_datos ->> 'textura', '')), '') IS NOT NULL
        AND NULLIF(pg_catalog.btrim(coalesce(p_datos ->> 'diseno_lateral', '')), '') IS NOT NULL
        AND NULLIF(pg_catalog.btrim(coalesce(p_datos ->> 'terminacion_nuca', '')), '') IS NOT NULL
        AND NULLIF(pg_catalog.btrim(coalesce(p_datos ->> 'estilo_barba', '')), '') IS NOT NULL
        THEN 'Personalizado'
      ELSE diseno_actual.estado_diseno
    END;

    UPDATE public.disenos_corte AS d
    SET id_estilo = NULLIF(p_datos ->> 'id_estilo', '')::uuid,
        nombre_diseno = p_datos ->> 'nombre_diseno',
        tipo_degradado = NULLIF(p_datos ->> 'tipo_degradado', ''),
        longitud_superior = NULLIF(p_datos ->> 'longitud_superior', ''),
        textura = NULLIF(p_datos ->> 'textura', ''),
        diseno_lateral = NULLIF(p_datos ->> 'diseno_lateral', ''),
        terminacion_nuca = NULLIF(p_datos ->> 'terminacion_nuca', ''),
        estilo_barba = NULLIF(p_datos ->> 'estilo_barba', ''),
        observaciones = NULLIF(p_datos ->> 'observaciones', ''),
        estado_diseno = estado_siguiente
    WHERE d.id_diseno = p_id_diseno
      AND d.id_cliente = cliente_actual
    RETURNING d.* INTO diseno_actual;
  END IF;

  UPDATE public.hito3_offline_sync_ops
  SET resultado_version = diseno_actual.actualizado_en
  WHERE id_operacion = p_id_operacion
    AND usuario_id = usuario_actual;

  RETURN NEXT diseno_actual;
  RETURN;
END
$function$;

REVOKE ALL ON FUNCTION public.hito3_sincronizar_diseno(
  UUID, UUID, UUID, TEXT, TIMESTAMPTZ, JSONB
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.hito3_sincronizar_diseno(
  UUID, UUID, UUID, TEXT, TIMESTAMPTZ, JSONB
) TO authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
