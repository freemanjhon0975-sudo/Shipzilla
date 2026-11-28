-- Esquema principal
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE TABLE IF NOT EXISTS usuarios(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 email text UNIQUE NOT NULL CHECK(email=lower(email)),
 password_hash text NOT NULL,
 nombre_completo text NOT NULL, cedula text, casillero text UNIQUE, telefono text,
 es_admin boolean NOT NULL DEFAULT false,
 es_trabajador boolean NOT NULL DEFAULT false,
 permisos text[] NOT NULL DEFAULT '{}',          -- 'paquetes','incidencias','clientes'
 mfa_secret text, mfa_activo boolean NOT NULL DEFAULT false,
 intentos_fallidos int NOT NULL DEFAULT 0, bloqueado_hasta timestamptz,
 created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS reset_tokens(
 token_hash text PRIMARY KEY, usuario_id uuid REFERENCES usuarios ON DELETE CASCADE,
 expira timestamptz NOT NULL, usado boolean NOT NULL DEFAULT false);
CREATE TABLE IF NOT EXISTS sucursales(id serial PRIMARY KEY, nombre text NOT NULL);
CREATE TABLE IF NOT EXISTS paquetes(
 id bigserial PRIMARY KEY, codigo text UNIQUE NOT NULL,
 usuario_id uuid REFERENCES usuarios ON DELETE SET NULL,
 casillero text, descripcion text, tienda text,
 etapa int NOT NULL DEFAULT 1 CHECK(etapa BETWEEN 1 AND 6),
 ubicacion text, sucursal_id int REFERENCES sucursales,
 peso_lb numeric CHECK(peso_lb >= 0), fecha_estimada date,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS paquete_eventos(
 id bigserial PRIMARY KEY, paquete_id bigint REFERENCES paquetes ON DELETE CASCADE,
 etapa int NOT NULL, ubicacion text, nota text, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS incidencias(
 id bigserial PRIMARY KEY, usuario_id uuid REFERENCES usuarios ON DELETE CASCADE,
 asunto text NOT NULL, mensaje text NOT NULL, estado text NOT NULL DEFAULT 'abierta',
 created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS idx_eventos_paq ON paquete_eventos(paquete_id,created_at);
