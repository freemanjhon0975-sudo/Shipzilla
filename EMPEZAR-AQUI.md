# Empezar en tu computadora

Este paquete ya incluye el archivo `.env` en la raíz, junto a `docker-compose.yml`. No tienes que renombrar ni copiar otra plantilla. Las páginas, incluido el panel del cliente, ya están en `public/`.

## Lo que dejé preparado

- Contraseñas internas nuevas y configuración para `http://localhost:8080`.
- Gmail: servidor y puerto configurados; tus datos personales siguen vacíos.
- CAPTCHA desactivado para pruebas locales: tanto `.env` como `public/config.js` ya están coordinados. No necesitas Cloudflare para comenzar.
- No se ha publicado nada ni cambiado el proyecto de la vista de Lovable.

## Lo que haces tú

1. Extrae el ZIP completo en una carpeta **nueva**. Dentro, abre `proyecto/`.
2. Instala y abre Docker Desktop: https://www.docker.com/products/docker-desktop/ .
3. Para enviar correos, abre `.env` con un editor de texto y completa únicamente:

```text
SMTP_USER=tu_correo_de_Gmail
SMTP_PASS=tu_contraseña_de_aplicación
SMTP_FROM=tu_correo_de_Gmail
```

Usa el mismo correo en SMTP_USER y SMTP_FROM. Obtén la contraseña de aplicación en https://myaccount.google.com/apppasswords después de activar la verificación en dos pasos. No uses la contraseña normal de Gmail ni me envíes ninguna contraseña. Guarda el archivo sin cambiar su nombre a `.env.txt`.

Puedes iniciar sin completar Gmail, pero **la recuperación de contraseña por correo no funcionará** hasta configurarlo. Gmail y la descarga inicial de Docker requieren conexión a internet; no necesitas un sitio público.

4. Abre una terminal en `proyecto/`, donde está `docker-compose.yml`, y ejecuta:

```sh
docker compose config --quiet
docker compose up -d --build --wait --wait-timeout 180
```

5. Abre http://localhost:8080/auth.html para registrarte e iniciar sesión. El panel del cliente ya está incluido.
6. Comprueba los servicios y las pruebas:

```sh
docker compose ps
docker compose exec -T api npm test
```

En Linux, macOS o Windows con Git Bash/WSL puedes ejecutar además:

```sh
sh scripts/comprobar-docker.sh
```

## Si ya arrancaste una versión anterior

No reemplaces el `.env` antiguo ni borres su base: este paquete contiene contraseñas internas **nuevas**, que no coinciden con las de un volumen anterior. Haz copia de seguridad y conserva tu configuración original; consulta README.md para actualizar una base existente. Esta entrega está preparada para una instalación nueva.

## Protección y límites

- El ZIP contiene un `.env` privado con las claves internas. No lo publiques, no lo subas a GitHub ni lo compartas. Puedes eliminar el ZIP después de extraerlo y conservar un respaldo privado.
- No cambies NODE_ENV a production durante la prueba con HTTP. Antes de publicar necesitas HTTPS y activar el CAPTCHA con claves reales.
- No añadas CAPTCHA solo en un archivo: la clave pública va en `public/config.js` y la secreta en `.env`. Si lo activas, usa `auth.html`, no el modal de inicio.
- Esta entrega no configura un dominio ni certificados. Docker y el correo real deben comprobarse en tu equipo; no se han ejecutado aquí.
- Para crear el primer administrador sigue README.md. No se incluyen cuentas ni datos inventados.
- Si aparece un error, comparte únicamente el mensaje sin contraseñas ni datos de clientes. No uses `docker compose down -v`: borra la base.
