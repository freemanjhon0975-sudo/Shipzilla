FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY index.html auth.html panel.html admin.html empleado.html /usr/share/nginx/html/
COPY style.css logic.js auth-guard.js calculadora.js config.js /usr/share/nginx/html/
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s CMD wget -q --spider http://localhost/index.html || exit 1
