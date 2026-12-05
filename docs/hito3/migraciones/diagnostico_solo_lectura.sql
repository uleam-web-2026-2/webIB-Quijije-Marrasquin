-- Corte Ideal — diagnóstico previo a las migraciones Hito 3.
-- Ejecutar este archivo primero desde Supabase SQL Editor.
-- Todas las consultas son de lectura. No devuelve filas de negocio ni datos personales.
BEGIN TRANSACTION READ ONLY;

-- Tablas y columnas que requiere la aplicación y la migración 001.
SELECT
  c.table_name,
  c.column_name,
  c.data_type,
  c.is_nullable,
  c.column_default
FROM information_schema.columns AS c
WHERE c.table_schema = 'public'
  AND c.table_name IN (
    'clientes',
    'barberias',
    'estilos_base',
    'disenos_corte',
    'envios_diseno'
  )
ORDER BY c.table_name, c.ordinal_position;

-- Restricciones e índices únicos relevantes; no expone registros.
SELECT
  t.relname AS tabla,
  con.conname AS restriccion,
  CASE con.contype
    WHEN 'p' THEN 'PRIMARY KEY'
    WHEN 'u' THEN 'UNIQUE'
    WHEN 'f' THEN 'FOREIGN KEY'
    WHEN 'c' THEN 'CHECK'
    ELSE con.contype::text
  END AS tipo,
  pg_get_constraintdef(con.oid, true) AS definicion
FROM pg_constraint AS con
JOIN pg_class AS t ON t.oid = con.conrelid
JOIN pg_namespace AS n ON n.oid = t.relnamespace
WHERE n.nspname = 'public'
  AND t.relname IN ('clientes', 'barberias', 'disenos_corte', 'envios_diseno')
ORDER BY t.relname, con.conname;

-- Estado actual de RLS y FORCE RLS.
SELECT
  c.relname AS tabla,
  c.relrowsecurity AS rls_habilitado,
  c.relforcerowsecurity AS rls_forzado
FROM pg_class AS c
JOIN pg_namespace AS n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname IN ('clientes', 'barberias', 'estilos_base', 'disenos_corte', 'envios_diseno')
ORDER BY c.relname;

-- Políticas desplegadas. Las expresiones no contienen datos de usuarios.
SELECT
  schemaname,
  tablename,
  policyname,
  roles,
  cmd,
  qual,
  with_check
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN ('clientes', 'barberias', 'estilos_base', 'disenos_corte', 'envios_diseno')
ORDER BY tablename, policyname;

-- Funciones RPC y funciones de trigger existentes relacionadas con Hito 3.
SELECT
  p.proname AS funcion,
  pg_get_function_identity_arguments(p.oid) AS argumentos,
  p.prosecdef AS security_definer,
  has_function_privilege('anon', p.oid, 'EXECUTE') AS ejecutable_por_anon,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') AS ejecutable_por_authenticated
FROM pg_proc AS p
JOIN pg_namespace AS n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND (p.proname LIKE 'hito3_%' OR p.proname = 'handle_new_user')
ORDER BY p.proname, pg_get_function_identity_arguments(p.oid);

-- Resumen de grupos duplicados. Solo emite conteos, nunca valores de negocio.
DO $duplicates$
DECLARE
  grupos BIGINT;
BEGIN
  IF to_regclass('public.clientes') IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'clientes'
        AND column_name = 'usuario_id'
    )
  THEN
    EXECUTE 'SELECT count(*) FROM (
      SELECT usuario_id FROM public.clientes
      WHERE usuario_id IS NOT NULL GROUP BY usuario_id HAVING count(*) > 1
    ) AS d' INTO grupos;
    RAISE NOTICE 'Grupos duplicados clientes.usuario_id: %', grupos;
  ELSE
    RAISE NOTICE 'Se omitió clientes.usuario_id: falta la tabla o la columna requerida.';
  END IF;

  IF to_regclass('public.barberias') IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'barberias'
        AND column_name = 'usuario_id'
    )
  THEN
    EXECUTE 'SELECT count(*) FROM (
      SELECT usuario_id FROM public.barberias
      WHERE usuario_id IS NOT NULL GROUP BY usuario_id HAVING count(*) > 1
    ) AS d' INTO grupos;
    RAISE NOTICE 'Grupos duplicados barberias.usuario_id: %', grupos;
  ELSE
    RAISE NOTICE 'Se omitió barberias.usuario_id: falta la tabla o la columna requerida.';
  END IF;

  IF to_regclass('public.estilos_base') IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'estilos_base'
        AND column_name = 'nombre'
    )
  THEN
    EXECUTE 'SELECT count(*) FROM (
      SELECT nombre FROM public.estilos_base GROUP BY nombre HAVING count(*) > 1
    ) AS d' INTO grupos;
    RAISE NOTICE 'Grupos duplicados estilos_base.nombre: %', grupos;
  ELSE
    RAISE NOTICE 'Se omitió estilos_base.nombre: falta la tabla o la columna requerida.';
  END IF;

  IF to_regclass('public.disenos_corte') IS NOT NULL
    AND (
      SELECT count(*) = 2
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'disenos_corte'
        AND column_name IN ('id_cliente', 'nombre_diseno')
    )
  THEN
    EXECUTE 'SELECT count(*) FROM (
      SELECT id_cliente, nombre_diseno FROM public.disenos_corte
      GROUP BY id_cliente, nombre_diseno HAVING count(*) > 1
    ) AS d' INTO grupos;
    RAISE NOTICE 'Grupos duplicados disenos_corte por cliente/nombre: %', grupos;
  ELSE
    RAISE NOTICE 'Se omitió disenos_corte por cliente/nombre: faltan la tabla o columnas requeridas.';
  END IF;

  IF to_regclass('public.envios_diseno') IS NOT NULL
    AND (
      SELECT count(*) = 2
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'envios_diseno'
        AND column_name IN ('id_diseno', 'id_barberia')
    )
  THEN
    EXECUTE 'SELECT count(*) FROM (
      SELECT id_diseno, id_barberia FROM public.envios_diseno
      GROUP BY id_diseno, id_barberia HAVING count(*) > 1
    ) AS d' INTO grupos;
    RAISE NOTICE 'Grupos duplicados envios_diseno por diseño/barbería: %', grupos;
  ELSE
    RAISE NOTICE 'Se omitió envios_diseno por diseño/barbería: faltan la tabla o columnas requeridas.';
  END IF;
END
$duplicates$;

-- Comprobación estática de prerequisitos y columnas referenciadas por 001.
WITH esperadas(tabla, columna) AS (
  VALUES
    ('clientes', 'id_cliente'),
    ('clientes', 'usuario_id'),
    ('clientes', 'nombre'),
    ('barberias', 'id_barberia'),
    ('barberias', 'usuario_id'),
    ('barberias', 'nombre'),
    ('barberias', 'costo_servicio'),
    ('estilos_base', 'id_estilo'),
    ('disenos_corte', 'id_diseno'),
    ('disenos_corte', 'id_cliente'),
    ('disenos_corte', 'id_estilo'),
    ('disenos_corte', 'estado_diseno'),
    ('disenos_corte', 'actualizado_en')
)
SELECT
  e.tabla,
  e.columna,
  (c.column_name IS NOT NULL) AS existe
FROM esperadas AS e
LEFT JOIN information_schema.columns AS c
  ON c.table_schema = 'public'
  AND c.table_name = e.tabla
  AND c.column_name = e.columna
ORDER BY e.tabla, e.columna;

COMMIT;
