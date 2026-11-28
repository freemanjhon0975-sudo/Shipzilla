# Proyecto unificado — entrega 7

## Paquete preparado para instalación local nueva
Empieza por `EMPEZAR-AQUI.md`. Esta variante incluye un `.env` privado ya colocado en la raíz, con claves internas nuevas, Gmail preconfigurado sin tus credenciales y CAPTCHA desactivado para pruebas. No copies `.env.example` encima de ese archivo. Los pasos generales de configuración siguientes sirven como referencia para instalaciones manuales. No uses las claves nuevas con un volumen antiguo sin conservar su configuración original.

Los 14 archivos enviados están preservados en `originales-recibidos/`. Las páginas conectadas están en `public/`. Esta entrega es independiente de la vista previa de Lovable.

## Qué quedó conectado
- `panel.html`: nombre y casillero reales de sesión, paquetes propios, enlace al rastreo, envío de incidencias y cierre de sesión mediante la API existente. No añade endpoints ni un historial de incidencias que el servidor no ofrece.
- `scripts/comprobar-docker.sh` y `COMPROBACIONES.md`: comprobación automática de Docker y pasos para correo, CAPTCHA y HTTPS; no sustituyen la prueba en tu equipo.
- `admin.html`: paquetes, incidencias, edición de clientes, trabajadores y calculadora mediante la misma API y cookie HttpOnly.
- `empleado.html`: módulos autorizados por el servidor; redirección tras MFA a la página del empleado.
- Calculadora: conserva las tarifas y fórmulas recibidas; configuración y cotizaciones compartidas en PostgreSQL, sin simular guardado local si falla la API.
- Peso, fecha estimada y teléfono se conservan en el esquema común. Estados `abierta`, `en_proceso` y `resuelta`; `cerrada` sigue admitido por compatibilidad.
- Permisos canónicos: `paquetes`, `incidencias`, `clientes`, `calculadora`. Envíos corresponde a paquetes; pedidos corresponde a incidencias. Nunca asignar permisos solo desde el navegador.
- Historial de paquetes creado por el trigger SQL una sola vez por cambio. Rastreo usa las seis etapas del proyecto anterior.
- `admin-anterior.html` conserva la administración original, incluido su visor de auditoría; la página recibida es ahora `admin.html`.
- Docker Compose incluye web, API y PostgreSQL, espera servicios saludables y monta los SQL de inicialización. La base no expone su puerto al exterior.
- GitHub Actions en `.github/workflows/docker-build.yml` publica imágenes web y API y configura emulación para amd64/arm64. Publicar imágenes no despliega el proyecto.

## Chequeo con Docker (base nueva)
1. Instalar e iniciar Docker Desktop o Docker Engine con Compose.
2. En la raíz extraída: `cp .env.example .env`.
3. Completar `POSTGRES_PASSWORD`, `APP_DB_PASSWORD`, `JWT_SECRET` y `MFA_KEY`. Generar contraseñas y JWT con `openssl rand -hex 32`; MFA_KEY debe ser exactamente 64 caracteres hexadecimales. APP_DB_PASSWORD debe poder incluirse en una URL: usar hexadecimal evita problemas con @, / o :.
4. Para prueba local mantener `NODE_ENV=development` y `APP_URL=http://localhost:8080`. En producción usar HTTPS y `NODE_ENV=production`; las cookies seguras no funcionan con HTTP.
5. Ejecutar:

```sh
docker compose config --quiet
docker compose build
docker compose up -d --wait
docker compose ps
curl -f http://localhost:8080/api/salud
docker compose logs --tail=100 api db web
docker compose exec api npm test
```

Abrir http://localhost:8080. Verificar que los tres servicios estén saludables. No usar `docker compose down -v` salvo que quieras borrar definitivamente la base de prueba.

### Primer administrador
Crear primero una cuenta normal desde `auth.html`. Luego el propietario de la base puede promoverla en una sesión SQL de mantenimiento:

```sh
docker compose exec db psql -U postgres -d app
```

En esa sesión (sustituir el correo por el real):

```sql
BEGIN;
ALTER TABLE usuarios DISABLE TRIGGER trg_priv;
UPDATE usuarios SET es_admin=true WHERE email='TU_CORREO_REAL';
ALTER TABLE usuarios ENABLE TRIGGER trg_priv;
COMMIT;
```

Esta excepción es únicamente para crear el primer administrador, mediante el acceso privado del propietario. No dejar desactivado el trigger. Cerrar la sesión y volver a iniciar sesión en la web; configurar MFA con una app autenticadora. Después gestionar trabajadores desde el panel.

### Base existente de la versión 2
No se vuelve a ejecutar la inicialización de PostgreSQL sobre un volumen ya creado. Hacer respaldo y ejecutar, como propietario y en este orden: `schema.sql`, `seguridad.sql`, `integracion.sql`, `permisos.sql`. Asegurar que `app_api` existe, tiene contraseña y NO es propietario, superusuario ni BYPASSRLS. No ejecutar el SQL original de calculadora: usa identidades ajenas a este esquema. Cuentas externas no se migran automáticamente. Si ya había permisos `envios`/`pedidos`, reasignarlos como `paquetes`/`incidencias` desde el administrador.

### CAPTCHA y correo
Por defecto CAPTCHA está desactivado y no carga una clave de ejemplo inválida. Para activarlo configurar el secreto real en `.env` y la clave pública real en `public/config.js` (`CAPTCHA_SITEKEY`), después reconstruir. El modal de la página principal aún no contiene CAPTCHA; con CAPTCHA activo usar `auth.html`. Completar SMTP real para recuperación por correo. No se ha comprobado envío SMTP ni CAPTCHA real.

## Verificación realizada
- Entrega 7: PostgreSQL aislado con el rol `app_api` y navegador contra la API real. Registro/acceso de cliente, lectura de paquete propio y exclusión de paquete ajeno, envío de incidencia confirmado en SQL, rastreo, cambio de etapa tras Actualizar y cierre de sesión aprobados; escritorio/móvil revisados sin errores de ejecución. Cuentas y registros de prueba eliminados. Esta comprobación no usa Docker ni servicios externos reales.
- Nueve pruebas automatizadas de cálculo, estados y permisos: aprobadas.
- Sintaxis de JS y del script de inicialización: aprobada.
- SQL ejecutado sobre PostgreSQL 16 aislado: aprobado; API usa un rol no propietario.
- Nginx instalado por separado: configuración válida y reenvío real hacia la API probado.
- Navegador: login y MFA de administrador, alta/edición de paquetes, rastreo con historial sin duplicados, edición de teléfono, configuración y cotizaciones después de recargar. Empleado con permiso solo de calculadora: acceso y lectura compartida correctos; paquetes y clientes bloqueados. Pantallas escritorio/móvil de calculadora revisadas; sin errores del navegador en pruebas finales.
- `docker compose config --quiet`: aprobado con valores locales de prueba.
- Auditoría npm de dependencias: cero vulnerabilidades reportadas al revisar; no garantiza ausencia de vulnerabilidades futuras.
- NO se construyeron ni arrancaron contenedores: este entorno no tiene un motor Docker disponible. El chequeo de imágenes, arranque en Docker y publicación GHCR debe hacerse en tu equipo/GitHub. Tampoco se verificó tu base real.

## Pendientes que impiden afirmar que todo está completo
- El panel del cliente ya está incluido. El arranque de contenedores, SMTP, CAPTCHA y HTTPS requieren comprobaciones en tu equipo con tus servicios reales.
- Sucursal del casillero no existe en los datos recibidos del esquema común: el panel muestra “—”; no se inventa una asignación.
- El asistente de dirección de inicio sigue siendo una vista previa y no crea un casillero activo; el registro asigna el casillero real.
- El módulo “clientes” del empleado no tiene pestaña propia en el archivo recibido; el panel admin sí conserva su gestión. Para el empleado asignar los módulos que sí contiene: paquetes, incidencias o calculadora.
- Las “facturas” de la calculadora siguen siendo cotizaciones estimadas tal como en el archivo recibido, no documentos fiscales ni cobros.
- Verificar HTTPS, dominio, SMTP, CAPTCHA y respaldo antes de producción.

Esta variante local incluye un .env privado con claves internas generadas, pero no credenciales de Gmail, cuentas de prueba, dependencias, archivos Git ni resultados de pruebas. No compartas ni publiques este ZIP.
