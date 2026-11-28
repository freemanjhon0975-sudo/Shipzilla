-- Compatible también con una base creada con la versión 2.
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS telefono text;
ALTER TABLE paquetes ADD COLUMN IF NOT EXISTS peso_lb numeric CHECK(peso_lb >= 0);
ALTER TABLE paquetes ADD COLUMN IF NOT EXISTS fecha_estimada date;
CREATE TABLE IF NOT EXISTS calc_config(id text PRIMARY KEY, data jsonb NOT NULL DEFAULT '{}', updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS cotizaciones(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), numero text UNIQUE NOT NULL,
 cliente text, paquete text, modo text NOT NULL CHECK(modo IN ('aereo','maritimo')),
 total numeric(12,2) NOT NULL CHECK(total >= 0), datos jsonb NOT NULL DEFAULT '{}',
 creado_por uuid REFERENCES usuarios ON DELETE SET NULL, created_at timestamptz NOT NULL DEFAULT now());
INSERT INTO calc_config(id,data) VALUES('default','{}') ON CONFLICT DO NOTHING;
ALTER TABLE calc_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE cotizaciones ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS calc_read ON calc_config;
CREATE POLICY calc_read ON calc_config FOR SELECT USING(true);
DROP POLICY IF EXISTS calc_write ON calc_config;
CREATE POLICY calc_write ON calc_config FOR ALL USING(app_staff('calculadora')) WITH CHECK(app_staff('calculadora'));
DROP POLICY IF EXISTS cot_staff ON cotizaciones;
CREATE POLICY cot_staff ON cotizaciones FOR SELECT USING(app_staff('calculadora'));
DROP POLICY IF EXISTS cot_insert ON cotizaciones;
CREATE POLICY cot_insert ON cotizaciones FOR INSERT WITH CHECK(app_staff('calculadora') AND creado_por=app_uid());
-- Migrar únicamente los alias usados por las páginas recibidas.
-- Ejecutar esta actualización como administrador de aplicación si ya existen trabajadores.
