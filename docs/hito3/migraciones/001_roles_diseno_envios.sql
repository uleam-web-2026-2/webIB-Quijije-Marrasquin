BEGIN;

-- Corte Ideal — Hito 3, migración incremental 001.
-- Ejecutar el archivo completo desde Supabase SQL Editor tras revisar el preflight.
-- No elimina registros ni crea barberías de demostración.
-- Si hay políticas inesperadas o envíos duplicados, el preflight detiene la migración.

DO $preflight$
DECLARE
  unexpected_policies TEXT;
  missing_columns TEXT;
  invalid_id_types TEXT;
BEGIN
  IF to_regclass('public.clientes') IS NULL
    OR to_regclass('public.barberias') IS NULL
    OR to_regclass('public.estilos_base') IS NULL
    OR to_regclass('public.disenos_corte') IS NULL
    OR to_regclass('public.envios_diseno') IS NULL
  THEN
    RAISE EXCEPTION 'Falta una tabla del esquema Hito 2. No se modificó ninguna tabla.';
  END IF;

  WITH requeridas(tabla, columna) AS (
    VALUES
      ('clientes', 'id_cliente'),
      ('clientes', 'usuario_id'),
      ('clientes', 'nombre'),
      ('barberias', 'id_barberia'),
      ('barberias', 'usuario_id'),
      ('barberias', 'nombre'),
      ('barberias', 'ubicacion'),
      ('barberias', 'descripcion'),
      ('estilos_base', 'id_estilo'),
      ('estilos_base', 'nombre'),
      ('estilos_base', 'descripcion'),
      ('disenos_corte', 'id_diseno'),
      ('disenos_corte', 'id_cliente'),
      ('disenos_corte', 'id_estilo'),
      ('disenos_corte', 'nombre_diseno'),
      ('disenos_corte', 'tipo_degradado'),
      ('disenos_corte', 'longitud_superior'),
      ('disenos_corte', 'textura'),
      ('disenos_corte', 'diseno_lateral'),
      ('disenos_corte', 'terminacion_nuca'),
      ('disenos_corte', 'estilo_barba'),
      ('disenos_corte', 'observaciones'),
      ('disenos_corte', 'estado_diseno'),
      ('disenos_corte', 'creado_en'),
      ('disenos_corte', 'actualizado_en'),
      ('envios_diseno', 'id_envio'),
      ('envios_diseno', 'id_diseno'),
      ('envios_diseno', 'id_barberia'),
      ('envios_diseno', 'fecha_envio'),
      ('envios_diseno', 'estado_envio'),
      ('envios_diseno', 'respuesta'),
      ('envios_diseno', 'copia_diseno')
  )
  SELECT string_agg(format('%I.%I', tabla, columna), ', ')
    INTO missing_columns
  FROM requeridas AS r
  WHERE NOT EXISTS (
    SELECT 1
    FROM information_schema.columns AS c
    WHERE c.table_schema = 'public'
      AND c.table_name = r.tabla
      AND c.column_name = r.columna
  );

  IF missing_columns IS NOT NULL THEN
    RAISE EXCEPTION
      'Faltan columnas requeridas del esquema base (%). No se modificó ninguna tabla.',
      missing_columns;
  END IF;

  WITH required_ids(tabla, columna) AS (
    VALUES
      ('clientes', 'id_cliente'),
      ('clientes', 'usuario_id'),
      ('barberias', 'id_barberia'),
      ('barberias', 'usuario_id'),
      ('estilos_base', 'id_estilo'),
      ('disenos_corte', 'id_diseno'),
      ('envios_diseno', 'id_envio')
  )
  SELECT string_agg(format('%I.%I (%s)', r.tabla, r.columna, c.data_type), ', ')
    INTO invalid_id_types
  FROM required_ids AS r
  JOIN information_schema.columns AS c
    ON c.table_schema = 'public'
    AND c.table_name = r.tabla
    AND c.column_name = r.columna
  WHERE c.data_type <> 'uuid';

  IF invalid_id_types IS NOT NULL THEN
    RAISE EXCEPTION
      'Los identificadores y referencias de usuario deben ser UUID (%). No se modificó ninguna tabla.',
      invalid_id_types;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.clientes
    WHERE usuario_id IS NOT NULL
    GROUP BY usuario_id
    HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION
      'Hay perfiles cliente duplicados por usuario_id. Revisarlos manualmente; la migración no elimina filas.';
  END IF;

  SELECT string_agg(format('%I.%I: %I', schemaname, tablename, policyname), ', ')
    INTO unexpected_policies
  FROM pg_policies
  WHERE schemaname = 'public'
    AND tablename IN ('clientes', 'barberias', 'estilos_base', 'disenos_corte', 'envios_diseno')
    AND policyname NOT IN (
      'Lectura publica de estilos',
      'Lectura publica de barberias',
      'Clientes leen su propio perfil',
      'Clientes leen sus propios disenos',
      'Clientes crean sus propios disenos',
      'Clientes actualizan sus propios disenos',
      'Hito3 estilos lectura publica',
      'Hito3 barberias lectura publica',
      'Hito3 clientes lectura limitada',
      'Hito3 disenos lectura autorizada',
      'Hito3 disenos insercion propia',
      'Hito3 disenos actualizacion propia',
      'Hito3 envios lectura autorizada'
    );

  IF unexpected_policies IS NOT NULL THEN
    RAISE EXCEPTION
      'Hay políticas RLS no inventariadas (%). Revisarlas manualmente antes de aplicar esta migración.',
      unexpected_policies;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.envios_diseno
    GROUP BY id_diseno, id_barberia
    HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION
      'Hay envíos repetidos para el mismo diseño y barbería. Revisarlos manualmente; la migración no elimina filas.';
  END IF;
END
$preflight$;

ALTER TABLE public.clientes
  ALTER COLUMN id_cliente SET DEFAULT gen_random_uuid();
ALTER TABLE public.barberias
  ALTER COLUMN id_barberia SET DEFAULT gen_random_uuid();
ALTER TABLE public.estilos_base
  ALTER COLUMN id_estilo SET DEFAULT gen_random_uuid();
ALTER TABLE public.disenos_corte
  ALTER COLUMN id_diseno SET DEFAULT gen_random_uuid();
ALTER TABLE public.envios_diseno
  ALTER COLUMN id_envio SET DEFAULT gen_random_uuid();

DO $cliente_usuario_unico$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_index AS i
    JOIN pg_attribute AS a
      ON a.attrelid = i.indrelid
      AND a.attname = 'usuario_id'
      AND NOT a.attisdropped
    WHERE i.indrelid = 'public.clientes'::regclass
      AND i.indisunique
      AND i.indimmediate
      AND i.indisvalid
      AND i.indisready
      AND i.indpred IS NULL
      AND i.indexprs IS NULL
      AND i.indnkeyatts = 1
      AND i.indnatts = 1
      AND i.indkey[0] = a.attnum
  ) THEN
    CREATE UNIQUE INDEX hito3_clientes_usuario_id_uidx
      ON public.clientes (usuario_id);
  END IF;
END
$cliente_usuario_unico$;

-- Se asigna a clientes un perfil básico al registrarse. Los metadatos nunca otorgan
-- el rol de barbería; esa asociación la realiza una persona administradora.
-- Para asignar una barbería existente a una cuenta Auth ya confirmada, la
-- administración debe desvincular primero el perfil cliente (sin borrar sus
-- diseños) y después asociar el UUID de Auth a la barbería correcta. Ejemplo
-- documental, completar solo en Supabase SQL Editor con UUID verificados:
-- UPDATE public.clientes SET usuario_id = NULL
--   WHERE usuario_id = '<AUTH_USER_UUID>'::uuid;
-- UPDATE public.barberias SET usuario_id = '<AUTH_USER_UUID>'::uuid
--   WHERE id_barberia = '<BARBERIA_UUID>'::uuid;
-- Verificar que ambas consultas afecten exactamente una fila y que la cuenta
-- quede asociada a un solo rol antes de probar la aplicación.
CREATE OR REPLACE FUNCTION public.hito3_crear_perfil_cliente()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  perfil_nombre TEXT;
BEGIN
  perfil_nombre := nullif(btrim(coalesce(NEW.raw_user_meta_data ->> 'nombre', '')), '');
  IF perfil_nombre IS NULL THEN
    perfil_nombre := coalesce(
      nullif(split_part(coalesce(NEW.email, ''), '@', 1), ''),
      'Cliente'
    );
  END IF;

  INSERT INTO public.clientes (usuario_id, nombre)
  VALUES (NEW.id, perfil_nombre)
  ON CONFLICT (usuario_id) DO NOTHING;

  RETURN NEW;
END
$function$;

REVOKE ALL ON FUNCTION public.hito3_crear_perfil_cliente() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS hito3_crear_perfil_cliente ON auth.users;
CREATE TRIGGER hito3_crear_perfil_cliente
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.hito3_crear_perfil_cliente();

-- La base impide transiciones no válidas incluso si se omite la interfaz.
CREATE OR REPLACE FUNCTION public.hito3_validar_diseno()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $function$
DECLARE
  caracteristicas_completas BOOLEAN;
BEGIN
  caracteristicas_completas :=
    NEW.id_estilo IS NOT NULL
    AND nullif(btrim(coalesce(NEW.tipo_degradado, '')), '') IS NOT NULL
    AND nullif(btrim(coalesce(NEW.longitud_superior, '')), '') IS NOT NULL
    AND nullif(btrim(coalesce(NEW.textura, '')), '') IS NOT NULL
    AND nullif(btrim(coalesce(NEW.diseno_lateral, '')), '') IS NOT NULL
    AND nullif(btrim(coalesce(NEW.terminacion_nuca, '')), '') IS NOT NULL
    AND nullif(btrim(coalesce(NEW.estilo_barba, '')), '') IS NOT NULL;

  IF TG_OP = 'INSERT' THEN
    IF NEW.estado_diseno IS DISTINCT FROM 'Borrador' THEN
      RAISE EXCEPTION 'Un diseño nuevo debe comenzar como Borrador.'
        USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.id_diseno IS DISTINCT FROM OLD.id_diseno
    OR NEW.id_cliente IS DISTINCT FROM OLD.id_cliente
    OR NEW.creado_en IS DISTINCT FROM OLD.creado_en
  THEN
    RAISE EXCEPTION 'No se pueden cambiar la identidad, propietario o fecha de creación del diseño.'
      USING ERRCODE = 'check_violation';
  END IF;

  IF OLD.estado_diseno = 'Finalizado' THEN
    RAISE EXCEPTION 'Un diseño Finalizado no se puede modificar.'
      USING ERRCODE = 'check_violation';
  END IF;

  IF OLD.estado_diseno = 'Borrador'
    AND NEW.estado_diseno NOT IN ('Borrador', 'Personalizado')
  THEN
    RAISE EXCEPTION 'La transición permitida desde Borrador es Personalizado.'
      USING ERRCODE = 'check_violation';
  END IF;

  IF OLD.estado_diseno = 'Personalizado'
    AND NEW.estado_diseno NOT IN ('Personalizado', 'Finalizado')
  THEN
    RAISE EXCEPTION 'La transición permitida desde Personalizado es Finalizado.'
      USING ERRCODE = 'check_violation';
  END IF;

  IF NEW.estado_diseno IN ('Personalizado', 'Finalizado')
    AND NOT caracteristicas_completas
  THEN
    RAISE EXCEPTION 'Completa todas las características obligatorias antes de personalizar o finalizar.'
      USING ERRCODE = 'check_violation';
  END IF;

  NEW.actualizado_en := clock_timestamp();
  RETURN NEW;
END
$function$;

REVOKE ALL ON FUNCTION public.hito3_validar_diseno() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS hito3_validar_diseno_insert ON public.disenos_corte;
CREATE TRIGGER hito3_validar_diseno_insert
  BEFORE INSERT ON public.disenos_corte
  FOR EACH ROW
  EXECUTE FUNCTION public.hito3_validar_diseno();

DROP TRIGGER IF EXISTS hito3_validar_diseno_update ON public.disenos_corte;
CREATE TRIGGER hito3_validar_diseno_update
  BEFORE UPDATE ON public.disenos_corte
  FOR EACH ROW
  EXECUTE FUNCTION public.hito3_validar_diseno();

-- Precio administrado, no editable por el cliente ni por una barbería desde la app.
-- El precio se copia al envío cuando la barbería acepta. NULL significa que aún no
-- existe un precio configurado; no se inventan importes para filas existentes.
ALTER TABLE public.barberias
  ADD COLUMN IF NOT EXISTS costo_servicio NUMERIC(10, 2);

ALTER TABLE public.envios_diseno
  ADD COLUMN IF NOT EXISTS costo_servicio NUMERIC(10, 2);

ALTER TABLE public.envios_diseno
  ADD COLUMN IF NOT EXISTS estado_pago TEXT NOT NULL DEFAULT 'Pendiente';

DO $constraints$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.barberias'::regclass
      AND conname = 'hito3_barberias_costo_positivo'
  ) THEN
    ALTER TABLE public.barberias
      ADD CONSTRAINT hito3_barberias_costo_positivo
      CHECK (costo_servicio IS NULL OR costo_servicio > 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.envios_diseno'::regclass
      AND conname = 'hito3_envios_costo_positivo'
  ) THEN
    ALTER TABLE public.envios_diseno
      ADD CONSTRAINT hito3_envios_costo_positivo
      CHECK (costo_servicio IS NULL OR costo_servicio > 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.envios_diseno'::regclass
      AND conname = 'hito3_envios_estado_pago'
  ) THEN
    ALTER TABLE public.envios_diseno
      ADD CONSTRAINT hito3_envios_estado_pago
      CHECK (estado_pago IN ('Pendiente', 'Pagado'));
  END IF;
END
$constraints$;

CREATE INDEX IF NOT EXISTS hito3_disenos_cliente_idx
  ON public.disenos_corte (id_cliente);

CREATE INDEX IF NOT EXISTS hito3_envios_diseno_idx
  ON public.envios_diseno (id_diseno);

CREATE INDEX IF NOT EXISTS hito3_envios_barberia_idx
  ON public.envios_diseno (id_barberia);

CREATE UNIQUE INDEX IF NOT EXISTS hito3_envios_diseno_barberia_uidx
  ON public.envios_diseno (id_diseno, id_barberia);

CREATE OR REPLACE FUNCTION public.hito3_es_cliente_propietario(p_id_cliente UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT auth.uid() IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.clientes AS c
      WHERE c.id_cliente = p_id_cliente
        AND c.usuario_id = auth.uid()
    )
$function$;

CREATE OR REPLACE FUNCTION public.hito3_barberia_ve_cliente(p_id_cliente UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT auth.uid() IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.envios_diseno AS e
      JOIN public.disenos_corte AS d ON d.id_diseno = e.id_diseno
      JOIN public.barberias AS b ON b.id_barberia = e.id_barberia
      WHERE d.id_cliente = p_id_cliente
        AND b.usuario_id = auth.uid()
    )
$function$;

CREATE OR REPLACE FUNCTION public.hito3_barberia_ve_diseno(p_id_diseno UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT auth.uid() IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.envios_diseno AS e
      JOIN public.barberias AS b ON b.id_barberia = e.id_barberia
      WHERE e.id_diseno = p_id_diseno
        AND b.usuario_id = auth.uid()
    )
$function$;

CREATE OR REPLACE FUNCTION public.hito3_cliente_ve_diseno(p_id_diseno UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT auth.uid() IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.disenos_corte AS d
      JOIN public.clientes AS c ON c.id_cliente = d.id_cliente
      WHERE d.id_diseno = p_id_diseno
        AND c.usuario_id = auth.uid()
    )
$function$;

CREATE OR REPLACE FUNCTION public.hito3_barberia_ve_envio(p_id_envio UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT auth.uid() IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.envios_diseno AS e
      JOIN public.barberias AS b ON b.id_barberia = e.id_barberia
      WHERE e.id_envio = p_id_envio
        AND b.usuario_id = auth.uid()
    )
$function$;

CREATE OR REPLACE FUNCTION public.hito3_obtener_mi_cliente()
RETURNS TABLE (
  id_cliente UUID,
  nombre TEXT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT c.id_cliente, c.nombre
  FROM public.clientes AS c
  WHERE auth.uid() IS NOT NULL
    AND c.usuario_id = auth.uid()
$function$;

CREATE OR REPLACE FUNCTION public.hito3_obtener_mi_barberia()
RETURNS TABLE (
  id_barberia UUID,
  nombre TEXT,
  ubicacion TEXT,
  descripcion TEXT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT b.id_barberia, b.nombre, b.ubicacion, b.descripcion
  FROM public.barberias AS b
  WHERE auth.uid() IS NOT NULL
    AND b.usuario_id = auth.uid()
$function$;

REVOKE ALL ON FUNCTION public.hito3_es_cliente_propietario(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.hito3_barberia_ve_cliente(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.hito3_barberia_ve_diseno(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.hito3_cliente_ve_diseno(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.hito3_barberia_ve_envio(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.hito3_obtener_mi_cliente() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.hito3_obtener_mi_barberia() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.hito3_es_cliente_propietario(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.hito3_barberia_ve_cliente(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.hito3_barberia_ve_diseno(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.hito3_cliente_ve_diseno(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.hito3_barberia_ve_envio(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.hito3_obtener_mi_cliente() TO authenticated;
GRANT EXECUTE ON FUNCTION public.hito3_obtener_mi_barberia() TO authenticated;

-- Reemplazar solo las políticas conocidas del Hito 2. El preflight detiene la
-- ejecución si hay otras políticas que requieran revisión.
DROP POLICY IF EXISTS "Lectura publica de estilos" ON public.estilos_base;
DROP POLICY IF EXISTS "Lectura publica de barberias" ON public.barberias;
DROP POLICY IF EXISTS "Clientes leen su propio perfil" ON public.clientes;
DROP POLICY IF EXISTS "Clientes leen sus propios disenos" ON public.disenos_corte;
DROP POLICY IF EXISTS "Clientes crean sus propios disenos" ON public.disenos_corte;
DROP POLICY IF EXISTS "Clientes actualizan sus propios disenos" ON public.disenos_corte;
DROP POLICY IF EXISTS "Hito3 estilos lectura publica" ON public.estilos_base;
DROP POLICY IF EXISTS "Hito3 barberias lectura publica" ON public.barberias;
DROP POLICY IF EXISTS "Hito3 clientes lectura limitada" ON public.clientes;
DROP POLICY IF EXISTS "Hito3 disenos lectura autorizada" ON public.disenos_corte;
DROP POLICY IF EXISTS "Hito3 disenos insercion propia" ON public.disenos_corte;
DROP POLICY IF EXISTS "Hito3 disenos actualizacion propia" ON public.disenos_corte;
DROP POLICY IF EXISTS "Hito3 envios lectura autorizada" ON public.envios_diseno;

CREATE POLICY "Hito3 estilos lectura publica"
  ON public.estilos_base
  FOR SELECT TO anon, authenticated
  USING (true);

CREATE POLICY "Hito3 barberias lectura publica"
  ON public.barberias
  FOR SELECT TO anon, authenticated
  USING (true);

CREATE POLICY "Hito3 clientes lectura limitada"
  ON public.clientes
  FOR SELECT TO authenticated
  USING (
    public.hito3_es_cliente_propietario(id_cliente)
    OR public.hito3_barberia_ve_cliente(id_cliente)
  );

CREATE POLICY "Hito3 disenos lectura autorizada"
  ON public.disenos_corte
  FOR SELECT TO authenticated
  USING (
    public.hito3_es_cliente_propietario(id_cliente)
    OR public.hito3_barberia_ve_diseno(id_diseno)
  );

CREATE POLICY "Hito3 disenos insercion propia"
  ON public.disenos_corte
  FOR INSERT TO authenticated
  WITH CHECK (
    public.hito3_es_cliente_propietario(id_cliente)
    AND estado_diseno = 'Borrador'
  );

CREATE POLICY "Hito3 disenos actualizacion propia"
  ON public.disenos_corte
  FOR UPDATE TO authenticated
  USING (public.hito3_es_cliente_propietario(id_cliente))
  WITH CHECK (public.hito3_es_cliente_propietario(id_cliente));

CREATE POLICY "Hito3 envios lectura autorizada"
  ON public.envios_diseno
  FOR SELECT TO authenticated
  USING (
    public.hito3_cliente_ve_diseno(id_diseno)
    OR public.hito3_barberia_ve_envio(id_envio)
  );

ALTER TABLE public.clientes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.barberias ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.estilos_base ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.disenos_corte ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.envios_diseno ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.clientes, public.barberias, public.estilos_base,
  public.disenos_corte, public.envios_diseno FROM PUBLIC, anon, authenticated;

GRANT SELECT ON TABLE public.estilos_base TO anon, authenticated;
GRANT SELECT (id_barberia, nombre, ubicacion, descripcion)
  ON TABLE public.barberias TO anon, authenticated;
GRANT SELECT (id_cliente, nombre) ON TABLE public.clientes TO authenticated;
GRANT SELECT ON TABLE public.disenos_corte, public.envios_diseno TO authenticated;
GRANT INSERT ON TABLE public.disenos_corte TO authenticated;
GRANT UPDATE (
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
  ON TABLE public.disenos_corte TO authenticated;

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
  usuario_id UUID := auth.uid();
  diseno public.disenos_corte;
  cliente_nombre TEXT;
  envio public.envios_diseno;
BEGIN
  IF usuario_id IS NULL THEN
    RAISE EXCEPTION 'Se requiere una sesión autenticada.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT d.*
    INTO diseno
  FROM public.disenos_corte AS d
  JOIN public.clientes AS c ON c.id_cliente = d.id_cliente
  WHERE d.id_diseno = p_id_diseno
    AND c.usuario_id = usuario_id
  FOR UPDATE OF d, c;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'El diseño no existe o no pertenece a esta cuenta.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT c.nombre
    INTO cliente_nombre
  FROM public.clientes AS c
  WHERE c.id_cliente = diseno.id_cliente
    AND c.usuario_id = usuario_id;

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
  usuario_id UUID := auth.uid();
  envio public.envios_diseno;
  costo_configurado NUMERIC(10, 2);
BEGIN
  IF usuario_id IS NULL THEN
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
    AND b.usuario_id = usuario_id
  FOR UPDATE OF e, b;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'La solicitud no existe o no pertenece a esta barbería.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT b.costo_servicio
    INTO costo_configurado
  FROM public.barberias AS b
  WHERE b.id_barberia = envio.id_barberia
    AND b.usuario_id = usuario_id;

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
