BEGIN;

DO $preflight$
BEGIN
  IF to_regclass('public.clientes') IS NULL
    OR to_regclass('public.barberias') IS NULL THEN
    RAISE EXCEPTION
      'Faltan las tablas del Hito 3. No se modificó ninguna tabla.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_proc AS p
    JOIN pg_namespace AS n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname = 'hito3_obtener_mi_cliente'
  ) THEN
    RAISE EXCEPTION
      'Falta hito3_obtener_mi_cliente. No se aplicó la migración.';
  END IF;
END
$preflight$;

CREATE TABLE IF NOT EXISTS public.hito3_solicitudes_barberia (
  id_solicitud UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id UUID NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  nombre TEXT NOT NULL,
  ubicacion TEXT NOT NULL,
  descripcion TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'pendiente'
    CHECK (estado IN ('pendiente', 'aprobada', 'rechazada')),
  creada_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  resuelta_en TIMESTAMPTZ,
  resuelta_por UUID REFERENCES auth.users (id),
  CONSTRAINT hito3_solicitud_nombre_valido
    CHECK (char_length(btrim(nombre)) BETWEEN 2 AND 120),
  CONSTRAINT hito3_solicitud_ubicacion_valido
    CHECK (char_length(btrim(ubicacion)) BETWEEN 2 AND 160),
  CONSTRAINT hito3_solicitud_descripcion_valido
    CHECK (char_length(btrim(descripcion)) BETWEEN 10 AND 1000),
  CONSTRAINT hito3_solicitud_resolucion_consistente
    CHECK (
      (estado = 'pendiente' AND resuelta_en IS NULL AND resuelta_por IS NULL)
      OR
      (estado <> 'pendiente' AND resuelta_en IS NOT NULL)
    )
);

CREATE UNIQUE INDEX IF NOT EXISTS hito3_solicitud_pendiente_unica
  ON public.hito3_solicitudes_barberia (usuario_id)
  WHERE estado = 'pendiente';

COMMENT ON TABLE public.hito3_solicitudes_barberia IS
  'Solicitudes de usuarios para convertirse en barberías. La aprobación administrativa es manual y no concede privilegios desde la interfaz.';

ALTER TABLE public.hito3_solicitudes_barberia ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.hito3_solicitudes_barberia
  FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON TABLE public.hito3_solicitudes_barberia
  TO authenticated;

DROP POLICY IF EXISTS hito3_solicitudes_barberia_select_own
  ON public.hito3_solicitudes_barberia;
CREATE POLICY hito3_solicitudes_barberia_select_own
  ON public.hito3_solicitudes_barberia
  FOR SELECT TO authenticated
  USING (usuario_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS hito3_solicitudes_barberia_insert_own
  ON public.hito3_solicitudes_barberia;
CREATE POLICY hito3_solicitudes_barberia_insert_own
  ON public.hito3_solicitudes_barberia
  FOR INSERT TO authenticated
  WITH CHECK (
    usuario_id = (SELECT auth.uid())
    AND estado = 'pendiente'
  );

CREATE OR REPLACE FUNCTION public.hito3_solicitar_barberia(
  p_nombre TEXT,
  p_ubicacion TEXT,
  p_descripcion TEXT
)
RETURNS SETOF public.hito3_solicitudes_barberia
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  usuario_actual UUID := auth.uid();
BEGIN
  IF usuario_actual IS NULL THEN
    RAISE EXCEPTION 'Se requiere una sesión autenticada.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.barberias AS b
    WHERE b.usuario_id = usuario_actual
  ) THEN
    RAISE EXCEPTION 'Esta cuenta ya tiene una barbería asignada.'
      USING ERRCODE = 'check_violation';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.hito3_solicitudes_barberia AS s
    WHERE s.usuario_id = usuario_actual
      AND s.estado = 'pendiente'
  ) THEN
    RAISE EXCEPTION 'Ya existe una solicitud pendiente.'
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN QUERY
  INSERT INTO public.hito3_solicitudes_barberia (
    usuario_id,
    nombre,
    ubicacion,
    descripcion
  )
  VALUES (
    usuario_actual,
    btrim(p_nombre),
    btrim(p_ubicacion),
    btrim(p_descripcion)
  )
  RETURNING *;
END
$function$;

REVOKE ALL ON FUNCTION public.hito3_solicitar_barberia(TEXT, TEXT, TEXT)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.hito3_solicitar_barberia(TEXT, TEXT, TEXT)
  TO authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
