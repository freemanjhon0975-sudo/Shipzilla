-- Auditoría, triggers y RLS. La API fija: SET app.user_id / app.rol por transacción.
CREATE TABLE IF NOT EXISTS auditoria(
 id bigserial PRIMARY KEY, actor uuid, accion text NOT NULL, objetivo uuid, detalle jsonb,
 created_at timestamptz NOT NULL DEFAULT now());
CREATE OR REPLACE FUNCTION app_uid() RETURNS uuid LANGUAGE sql STABLE AS
$$ SELECT nullif(current_setting('app.user_id',true),'')::uuid $$;
CREATE OR REPLACE FUNCTION app_es_admin() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS
$$ SELECT coalesce((SELECT es_admin FROM usuarios WHERE id=app_uid()),false) $$;

-- Bloquea escalada de privilegios
CREATE OR REPLACE FUNCTION proteger_privilegios() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF (NEW.es_admin,NEW.es_trabajador,NEW.permisos) IS DISTINCT FROM (OLD.es_admin,OLD.es_trabajador,OLD.permisos) THEN
  IF NOT app_es_admin() THEN RAISE EXCEPTION 'Sin permiso para cambiar privilegios'; END IF;
  INSERT INTO auditoria(actor,accion,objetivo,detalle) VALUES(app_uid(),'cambio_privilegios',NEW.id,
   jsonb_build_object('antes',jsonb_build_array(OLD.es_admin,OLD.es_trabajador,OLD.permisos),
                      'despues',jsonb_build_array(NEW.es_admin,NEW.es_trabajador,NEW.permisos)));
 END IF; RETURN NEW; END $$;
DROP TRIGGER IF EXISTS trg_priv ON usuarios;
CREATE TRIGGER trg_priv BEFORE UPDATE ON usuarios FOR EACH ROW EXECUTE FUNCTION proteger_privilegios();

CREATE OR REPLACE FUNCTION auditar_borrado() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN INSERT INTO auditoria(actor,accion,objetivo,detalle) VALUES(app_uid(),'eliminar_usuario',OLD.id,
 jsonb_build_object('email',OLD.email)); RETURN OLD; END $$;
DROP TRIGGER IF EXISTS trg_del ON usuarios;
CREATE TRIGGER trg_del AFTER DELETE ON usuarios FOR EACH ROW EXECUTE FUNCTION auditar_borrado();

-- Evento automático + updated_at
CREATE OR REPLACE FUNCTION evento_paquete() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF TG_OP='INSERT' OR NEW.etapa<>OLD.etapa OR NEW.ubicacion IS DISTINCT FROM OLD.ubicacion THEN
  INSERT INTO paquete_eventos(paquete_id,etapa,ubicacion) VALUES(NEW.id,NEW.etapa,NEW.ubicacion);
 END IF; RETURN NEW; END $$;
DROP TRIGGER IF EXISTS trg_evt ON paquetes;
CREATE TRIGGER trg_evt AFTER INSERT OR UPDATE ON paquetes FOR EACH ROW EXECUTE FUNCTION evento_paquete();
CREATE OR REPLACE FUNCTION touch() RETURNS trigger LANGUAGE plpgsql AS $$BEGIN NEW.updated_at=now(); NEW.casillero=upper(NEW.casillero); RETURN NEW; END$$;
DROP TRIGGER IF EXISTS trg_touch ON paquetes;
CREATE TRIGGER trg_touch BEFORE INSERT OR UPDATE ON paquetes FOR EACH ROW EXECUTE FUNCTION touch();

-- Rastreo público: solo datos no sensibles
CREATE OR REPLACE FUNCTION rastrear_paquete(p_codigo text) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER AS $$
 SELECT jsonb_build_object('codigo',p.codigo,'etapa',p.etapa,'ubicacion',p.ubicacion,
  'creado',p.created_at,'actualizado',p.updated_at,'sucursal',s.nombre,
  'eventos',coalesce((SELECT jsonb_agg(jsonb_build_object('etapa',e.etapa,'ubicacion',e.ubicacion,'fecha',e.created_at) ORDER BY e.created_at)
     FROM paquete_eventos e WHERE e.paquete_id=p.id),'[]'))
 FROM paquetes p LEFT JOIN sucursales s ON s.id=p.sucursal_id WHERE p.codigo=upper(p_codigo) $$;

-- RLS (defensa en profundidad; la API usa un rol no propietario "app_api")
ALTER TABLE paquetes ENABLE ROW LEVEL SECURITY;
ALTER TABLE incidencias ENABLE ROW LEVEL SECURITY;
ALTER TABLE auditoria ENABLE ROW LEVEL SECURITY;
CREATE OR REPLACE FUNCTION app_staff(p text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS
$$ SELECT coalesce((SELECT es_admin OR (es_trabajador AND p=ANY(permisos)) FROM usuarios WHERE id=app_uid()),false) $$;
DROP POLICY IF EXISTS paq_sel ON paquetes;  CREATE POLICY paq_sel ON paquetes FOR SELECT USING(usuario_id=app_uid() OR app_staff('paquetes'));
DROP POLICY IF EXISTS paq_all ON paquetes;  CREATE POLICY paq_all ON paquetes FOR ALL USING(app_staff('paquetes')) WITH CHECK(app_staff('paquetes'));
DROP POLICY IF EXISTS inc_own ON incidencias; CREATE POLICY inc_own ON incidencias FOR ALL USING(usuario_id=app_uid() OR app_staff('incidencias')) WITH CHECK(usuario_id=app_uid() OR app_staff('incidencias'));
DROP POLICY IF EXISTS aud_sel ON auditoria; CREATE POLICY aud_sel ON auditoria FOR SELECT USING(app_es_admin());
REVOKE INSERT,UPDATE,DELETE ON auditoria FROM PUBLIC;
