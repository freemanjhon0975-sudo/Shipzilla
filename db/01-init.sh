#!/bin/sh
set -eu
: "${APP_DB_PASSWORD:?Completa APP_DB_PASSWORD}"
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -v app_password="$APP_DB_PASSWORD" <<'SQL'
SELECT format('CREATE ROLE app_api LOGIN PASSWORD %L', :'app_password') WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname='app_api') \gexec
SQL
for sql in schema.sql seguridad.sql integracion.sql permisos.sql; do
 psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -f "/opt/db/$sql"
done
