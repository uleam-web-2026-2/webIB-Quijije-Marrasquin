-- Esquema relacional de Corte Ideal — Diseña tu propio estilo.
-- Este archivo documenta tablas, restricciones y políticas SELECT existentes;
-- conserva la línea base de Hito 2 y no debe ejecutarse como parte de esta
-- actualización local. El delta propuesto para Hito 3 está en
-- docs/hito3/migraciones/001_roles_diseno_envios.sql; la cola idempotente se
-- agrega incrementalmente en 002_sincronizacion_offline.sql. Según confirmación
-- del responsable, 001/002/003/004 se ejecutaron manualmente. La migración 005
-- se aplicó manualmente y se verificaron tabla, RLS, privilegios y triggers;
-- 006 se aplicó mediante CLI autenticado para solicitudes de barbería. La medición
-- incremental de atribución y conversión está en
-- docs/hito3/migraciones/005_analitica_conversion_cupon.sql. Este esquema es
-- documentación, no debe ejecutarse como migración.

-- Clientes de la aplicación. usuario_id puede ser NULL para registros de demostración.
CREATE TABLE IF NOT EXISTS public.clientes (
  id_cliente UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id UUID UNIQUE REFERENCES auth.users (id),
  nombre TEXT NOT NULL
);

COMMENT ON TABLE public.clientes IS
  'Personas propietarias de diseños personalizados.';

-- Catálogo de estilos que sirven como base para personalizar un corte.
CREATE TABLE IF NOT EXISTS public.estilos_base (
  id_estilo UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre TEXT NOT NULL UNIQUE,
  descripcion TEXT NOT NULL
);

COMMENT ON TABLE public.estilos_base IS
  'Estilos de corte disponibles como punto de partida para los diseños.';

-- Diseños personalizados creados por clientes a partir de un estilo base.
CREATE TABLE IF NOT EXISTS public.disenos_corte (
  id_diseno UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  id_cliente UUID NOT NULL REFERENCES public.clientes (id_cliente),
  id_estilo UUID REFERENCES public.estilos_base (id_estilo),
  nombre_diseno TEXT NOT NULL,
  tipo_degradado TEXT,
  longitud_superior TEXT,
  textura TEXT,
  diseno_lateral TEXT,
  terminacion_nuca TEXT,
  estilo_barba TEXT,
  observaciones TEXT,
  estado_diseno TEXT NOT NULL DEFAULT 'Borrador'
    CHECK (estado_diseno IN ('Borrador', 'Personalizado', 'Finalizado')),
  creado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT disenos_corte_finalizado_completo CHECK (
    estado_diseno <> 'Finalizado'
    OR (
      id_estilo IS NOT NULL
      AND tipo_degradado IS NOT NULL AND btrim(tipo_degradado) <> ''
      AND longitud_superior IS NOT NULL AND btrim(longitud_superior) <> ''
      AND textura IS NOT NULL AND btrim(textura) <> ''
      AND diseno_lateral IS NOT NULL AND btrim(diseno_lateral) <> ''
      AND terminacion_nuca IS NOT NULL AND btrim(terminacion_nuca) <> ''
      AND estilo_barba IS NOT NULL AND btrim(estilo_barba) <> ''
    )
  )
);

COMMENT ON TABLE public.disenos_corte IS
  'Diseños de corte personalizados pertenecientes a un cliente y basados opcionalmente en un estilo.';

-- Barberías registradas que pueden recibir diseños.
CREATE TABLE IF NOT EXISTS public.barberias (
  id_barberia UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id UUID UNIQUE REFERENCES auth.users (id),
  nombre TEXT NOT NULL,
  ubicacion TEXT NOT NULL,
  descripcion TEXT NOT NULL
);

COMMENT ON TABLE public.barberias IS
  'Barberías registradas como posibles destinatarias de diseños personalizados.';

-- Envíos de diseños a barberías; copia_diseno conserva las características enviadas.
CREATE TABLE IF NOT EXISTS public.envios_diseno (
  id_envio UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  id_diseno UUID NOT NULL REFERENCES public.disenos_corte (id_diseno),
  id_barberia UUID NOT NULL REFERENCES public.barberias (id_barberia),
  fecha_envio TIMESTAMPTZ NOT NULL DEFAULT now(),
  estado_envio TEXT NOT NULL DEFAULT 'Recibido'
    CHECK (estado_envio IN ('Recibido', 'Aceptado', 'Rechazado')),
  respuesta TEXT,
  copia_diseno JSONB NOT NULL,
  CONSTRAINT envios_diseno_copia_objeto_no_vacio CHECK (
    jsonb_typeof(copia_diseno) = 'object'
    AND copia_diseno <> '{}'::jsonb
  )
);

COMMENT ON TABLE public.envios_diseno IS
  'Registro de cada envío de un diseño a una barbería, con una copia de las características enviadas. La inmutabilidad debe protegerse mediante reglas de acceso.';

-- RLS está habilitado en las cinco tablas.
ALTER TABLE public.clientes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.estilos_base ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.disenos_corte ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.barberias ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.envios_diseno ENABLE ROW LEVEL SECURITY;

-- Políticas SELECT que, según la configuración confirmada, ya existen en Supabase.
CREATE POLICY "Lectura publica de estilos"
  ON public.estilos_base
  FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "Lectura publica de barberias"
  ON public.barberias
  FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "Clientes leen su propio perfil"
  ON public.clientes
  FOR SELECT
  TO authenticated
  USING (usuario_id = (SELECT auth.uid()));

CREATE POLICY "Clientes leen sus propios disenos"
  ON public.disenos_corte
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.clientes AS cliente
      WHERE cliente.id_cliente = disenos_corte.id_cliente
        AND cliente.usuario_id = (SELECT auth.uid())
    )
  );

CREATE POLICY "Clientes crean sus propios disenos"
  ON public.disenos_corte
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.clientes
      WHERE clientes.id_cliente = disenos_corte.id_cliente
        AND clientes.usuario_id = (SELECT auth.uid())
    )
  );

-- Semana 10, Fase 1: permitir cambiar el estado de los diseños propios.
-- Limitar los permisos directos de anon y authenticated a la columna de estado.
REVOKE UPDATE
  ON TABLE public.disenos_corte
  FROM anon, authenticated;

-- Retirar también posibles permisos UPDATE concedidos previamente por columna.
REVOKE UPDATE (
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
  estado_diseno,
  creado_en,
  actualizado_en
)
  ON TABLE public.disenos_corte
  FROM anon, authenticated;

GRANT UPDATE (estado_diseno)
  ON TABLE public.disenos_corte
  TO authenticated;

-- PostgreSQL no admite CREATE POLICY IF NOT EXISTS; reemplazar esta política
-- por nombre hace que esta sección pueda aplicarse más de una vez.
DROP POLICY IF EXISTS "Clientes actualizan sus propios disenos"
  ON public.disenos_corte;

CREATE POLICY "Clientes actualizan sus propios disenos"
  ON public.disenos_corte
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.clientes AS cliente
      WHERE cliente.id_cliente = disenos_corte.id_cliente
        AND cliente.usuario_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.clientes AS cliente
      WHERE cliente.id_cliente = disenos_corte.id_cliente
        AND cliente.usuario_id = (SELECT auth.uid())
    )
  );

-- Modelo objetivo Hito 3 (solo documental; el delta ejecutable está separado):
-- public.barberias.costo_servicio NUMERIC(10,2) NULL.
-- public.envios_diseno.costo_servicio NUMERIC(10,2) NULL.
-- public.envios_diseno.estado_pago TEXT NOT NULL DEFAULT 'Pendiente',
--   limitado a 'Pendiente' o 'Pagado'.
-- public.envios_diseno.monto_pagado NUMERIC(10,2) NULL,
--   cupon_aplicado TEXT NULL y referencia_pago UUID NULL, añadidos por
--   003_pago_simulado.sql. La referencia tiene unicidad parcial y la RPC
--   hito3_confirmar_pago_simulado calcula el total desde el costo del envío.
-- La migración 001 añade unicidad de (id_diseno, id_barberia), trigger de perfil,
-- validación de transiciones de diseño, RPC de perfiles/envíos, políticas RLS y
-- privilegios por columna. La migración 002 agrega la sincronización offline.
-- El responsable informa que 001/002/003/004 se aplicaron. La migración
-- 004_corregir_ambiguedad_usuario_id.sql reemplaza solo las RPC de envío y
-- respuesta para evitar la ambigüedad 42702.

-- Modelo de atribución y conversión definido por la migración 005.
-- La tabla contiene una fila por usuario; el origen se limita a valores
-- normalizados y la conversión solo se registra tras confirmar pago con cupón.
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

ALTER TABLE public.hito3_eventos_conversion ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.hito3_eventos_conversion FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.hito3_eventos_conversion TO authenticated;

CREATE POLICY hito3_eventos_conversion_select_own
  ON public.hito3_eventos_conversion
  FOR SELECT TO authenticated
  USING (usuario_id = (SELECT auth.uid()));

-- La migración 005 define triggers para crear la fila al registrar Auth y
-- registrar la primera conversión desde una transición validada a Pagado.
-- No se infieren fechas de llegada ni conversión para datos históricos.
