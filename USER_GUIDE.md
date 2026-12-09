# Shipzilla – Guía de Usuario

## 📋 Índice
- [Introducción](#introducción)
- [Arquitectura general](#arquitectura-general)
- [Roles y permisos](#roles-y-permisos)
  - [Administrador (admin)](#administrador-admin)
  - [Usuario final (user)](#usuario-final-user)
  - [Trabajador / Operador (worker)](#trabajador---operador-worker)
- [Instalación y puesta en marcha local](#instalación-y-puesta-en-marcha-local)
- [Uso de la aplicación](#uso-de-la-aplicación)
  - [Acceso y autenticación (MFA)](#acceso-y-autenticación-mfa)
  - [Panel de usuario (panel.html)](#panel-de-usuario-panelhtml)
  - [Gestión de paquetes y reclamos](#gestión-de-paquetes-y-reclamos)
- [Despliegue en la nube (Railway, etc.)](#despliegue-en-la-nube-railway-etc)
- [Mantenimiento y tareas comunes](#mantenimiento-y-tareas-comunes)
  - [Detener y reiniciar contenedores Docker](#detener-y-reiniciar-contenedores-docker)
  - [Crear copias de seguridad](#crear-copias-de-seguridad)
  - [Actualizaciones del código](#actualizaciones-del-código)
- [FAQ](#faq)

---

## Introducción
Shipzilla es una aplicación web de gestión de casilleros y paquetes. Permite a los usuarios registrar sus paquetes, consultar el estado y reportar incidencias. El proyecto está construido con **Node.js**, **PostgreSQL (Supabase)**, y se sirve a través de **NGINX** dentro de contenedores Docker.

---

## Arquitectura general
- **frontend** → archivos estáticos (`public/*.html`, `style.css`, `panel-integrado.css`).
- **api** → servidor Node (`src/server.js`) que expone endpoints REST y gestiona la lógica de MFA, JWT y acceso a Supabase.
- **nginx** → proxy inverso que entrega los HTML y redirige `/api/*` al contenedor `api`.
- **Supabase** → base de datos PostgreSQL externa; la cadena de conexión está en `.env` (`DATABASE_URL`).

---

## Roles y permisos
### Administrador (admin)
- Acceso total a todas las páginas (`admin.html`, `panel.html`).
- Puede ver y editar **todas** las métricas, usuarios y paquetes.
- Tiene capacidad para crear/activar usuarios, resetear MFA y gestionar la base de datos.
- **Interfaz**: barra de navegación con opciones de *Gestión*, *Usuarios*, *Configuración*.

### Usuario final (user)
- Acceso a **login/auth**, panel personal (`panel.html`).
- Puede consultar sus paquetes, reportar incidencias y actualizar su perfil.
- No puede ver datos de otros usuarios.
- **Interfaz**: barra lateral con los botones *Mis paquetes*, *Reportar problema*, *Mi perfil*.

### Trabajador / Operador (worker)
- Rol interno (por ejemplo, personal de la oficina). 
- Acceso a una vista simplificada del panel que muestra únicamente paquetes asignados y estado de entregas.
- No tiene acceso a la gestión de usuarios ni a configuraciones del sistema.
- **Interfaz**: versión reducida del `panel.html` (puedes crear una copia `worker.html` con los mismos estilos pero sin secciones de administración).

---

## Instalación y puesta en marcha local
1. **Prerequisitos**
   - Docker Desktop (Windows) instalado y corriendo.
   - Git Bash (ejecutado como Administrador).
   - `docker-compose` disponible en el PATH.
2. **Clonar el proyecto**
   ```bash
   git clone https://github.com/freemanjhon0975-sudo/Shipzilla.git
   cd Shipzilla/PROJECT/proyecto
   ```
3. **Configurar variables de entorno**
   - Copia `.env.example` a `.env` y coloca tu `DATABASE_URL` de Supabase, `JWT_SECRET`, etc.
4. **Levantar los contenedores**
   ```bash
   docker-compose down          # detener si había algo corriendo
   docker-compose build --no-cache
   docker-compose up -d
   ```
5. Abre el navegador en `http://localhost:8080`.

---

## Uso de la aplicación
### Acceso y autenticación (MFA)
- La página `auth.html` guía al usuario paso a paso:
  1. **Ingresar email / usuario**.
  2. **Escanear QR** con Google Authenticator (solo una vez).
  3. **Ingresar código OTP**.
- Si el usuario vuelve a escanear, el backend detecta y **no crea un segundo secreto** (se limpian duplicados automáticamente).

### Panel de usuario (`panel.html`)
- **Sidebar** con navegación.
- **Stat cards** muestran paquetes activos, en camino y entregados.
- **Tablas** de paquetes con tarjetas de información.
- **Formulario de incidencias** para reportar problemas.
- **Sección de perfil** con datos personales y botón de logout.

### Gestión de paquetes y reclamos
- Los paquetes aparecen en la cuadrícula `paq-grid`.
- Cada tarjeta tiene botón *Ver* que abre detalle (puedes ampliar con modal si lo deseas).
- El formulario de incidencias envía datos al endpoint `/api/incidencia` y muestra mensajes de éxito/error.

---

## Despliegue en la nube (Railway, etc.)
1. Crea un proyecto en Railway y conecta tu repositorio GitHub.
2. En **Variables** añade los mismos valores que en tu `.env` (incluido `DATABASE_URL`).
3. Railway detectará el `Dockerfile` y el `docker-compose.yml`; el despliegue será automático.
4. Obtén la URL pública (`https://<nombre>.railway.app`) y úsala en dispositivos móviles.

---

## Mantenimiento y tareas comunes
### Detener y reiniciar contenedores Docker
```bash
# Detener
docker-compose down
# Reiniciar (con nueva build si cambiaste código)
docker-compose build --no-cache
docker-compose up -d
```
Asegúrate de que Docker Desktop está abierto antes de ejecutar.

### Crear copias de seguridad
Puedes empaquetar todo el proyecto (código, docs, backups) en un zip:
```powershell
# Desde la raíz del proyecto
powershell -Command "Compress-Archive -Path . -DestinationPath 'C:\backup\Shipzilla_backup_$(Get-Date -Format yyyyMMdd).zip'"
```
El zip incluirá el código fuente, `.env.example`, y el archivo `USER_GUIDE.md`.

### Actualizaciones del código
```bash
git pull origin main
# Si has añadido nuevas dependencias
npm install   # (ejecuta dentro del contenedor o localmente si prefieres)
# Luego rebuild
docker-compose down && docker-compose build --no-cache && docker-compose up -d
```

---

## FAQ
- **¿Cómo cambiar la contraseña?** Usa la opción *Recuperar contraseña* en `auth.html`; el backend envía un email con enlace de reset.
- **¿Cómo resetear MFA de un usuario?** Desde la consola de supabase o vía endpoint admin `/api/admin/reset-mfa` (solo accesible como admin).
- **¿Qué ocurre si pierdo el backup?** Puedes volver a clonar el repo y volver a crear la base de datos con los scripts `supabase_setup.sql`.

---

### Nota final
Esta guía está incluida dentro del propio proyecto (`USER_GUIDE.md`). Cada vez que realices un backup con el comando de `Compress‑Archive`, la guía se empaquetará automáticamente junto al código fuente.
