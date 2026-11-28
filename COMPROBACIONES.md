# Comprobaciones pendientes de la entrega

## Docker en tu equipo
1. Instala e inicia Docker Desktop y abre una terminal en esta carpeta.
2. Esta variante ya incluye `.env` con las contraseñas internas. No lo sobrescribas con `.env.example`; completa tus datos de Gmail siguiendo EMPEZAR-AQUI.md. Nunca compartas ese archivo. Usa esta variante para una instalación nueva, no con un volumen antiguo y contraseñas distintas.
3. Para prueba local usa `NODE_ENV=development` y `APP_URL=http://localhost:8080`. No uses datos de producción para la prueba.
4. Ejecuta `sh scripts/comprobar-docker.sh`. En Windows puedes usar WSL o Git Bash; alternativamente ejecuta los comandos Docker del README uno por uno.
5. Abre http://localhost:8080/auth.html, crea una cuenta de prueba y entra. Debe abrirse `panel.html` mostrando tu nombre, casillero y tus paquetes, o el estado vacío si todavía no tienes paquetes.
6. Desde administración asigna un paquete al casillero de esa cuenta. Vuelve al panel del cliente, pulsa Actualizar y abre Ver rastreo. Confirma código y etapa.
7. Envía una incidencia desde el cliente. En administración comprueba que quedó asociada al cliente correcto. Usa una segunda cuenta de cliente para confirmar que no ve paquetes de la primera.
8. Cierra la sesión y abre `panel.html` de nuevo: no debe mostrar datos privados. Una página servida por sí sola no equivale a una sesión válida.

El script comprueba configuración, construcción, pruebas incluidas, salud de API/base y acceso desde Nginx; no simula usuarios ni valida CAPTCHA, correo o TLS.
Si falla, no borres el volumen para arreglarlo. Revisa localmente `docker compose logs --tail=100 api db web`; evita compartir valores privados o datos de clientes.

## Correo (SMTP)
Configura en `.env` el servidor, puerto, usuario, contraseña y remitente de tu proveedor actual (`SMTP_*`). Reinicia la API después de cambiarlo con `docker compose up -d --force-recreate api`.
Desde auth.html usa Olvidé mi contraseña con tu cuenta de prueba: confirma recepción, abre el enlace y cambia la contraseña. Verifica que el enlace usado no se puede reutilizar y que puedes entrar con la contraseña nueva.
No se ha comprobado el envío real: requiere tu proveedor configurado y acceso al buzón.

## CAPTCHA (Turnstile)
En el panel de Cloudflare Turnstile registra el dominio que utilizarás. Coloca la clave pública en `public/config.js` (`CAPTCHA_SITEKEY`) y el secreto solamente en `.env` (`CAPTCHA_SECRET`); reconstruye los contenedores.
Usa `auth.html` cuando CAPTCHA esté activo: el modal de inicio recibido no contiene el widget. Verifica registro y acceso válidos y que una solicitud sin CAPTCHA sea rechazada.
La clave pública y el secreto deben corresponder al mismo sitio. No se ha comprobado Turnstile real.

## HTTPS antes de producción
Esta entrega no instala certificados ni configura un dominio automáticamente. Coloca un proxy HTTPS delante del servicio web usando tu dominio real y certificados válidos; mantén la API y PostgreSQL privados.
Configura `APP_URL=https://TU_DOMINIO` y `NODE_ENV=production`, reinicia la API y verifica registro, acceso, cierre y recuperación desde esa dirección HTTPS. Confirma que la cookie `sid` es HttpOnly, Secure y SameSite=Strict. Con producción y HTTP el navegador no enviará esa cookie.
No cambies a cookies inseguras para evitar configurar HTTPS.

## Qué se comprobó aquí
Consulta README.md para distinguir pruebas de PostgreSQL/navegador de las comprobaciones que requieren Docker y servicios reales. No se ha desplegado ni publicado esta entrega. La vista de Lovable sigue aislada y muestra un error explícito al intentar usar datos.