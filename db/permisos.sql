GRANT USAGE ON SCHEMA public TO app_api;
GRANT SELECT, INSERT, UPDATE, DELETE ON usuarios, reset_tokens TO app_api;
GRANT SELECT ON sucursales TO app_api;
GRANT SELECT, INSERT, UPDATE, DELETE ON paquetes, incidencias TO app_api;
GRANT SELECT ON paquete_eventos, auditoria TO app_api;
GRANT SELECT, INSERT, UPDATE ON calc_config TO app_api;
GRANT SELECT, INSERT ON cotizaciones TO app_api;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO app_api;
REVOKE INSERT, UPDATE, DELETE ON auditoria, paquete_eventos FROM app_api;
