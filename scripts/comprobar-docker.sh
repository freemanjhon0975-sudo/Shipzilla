#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
command -v docker >/dev/null 2>&1 || { printf '%s\n' 'Instala e inicia Docker antes de continuar.'; exit 1; }
docker info >/dev/null 2>&1 || { printf '%s\n' 'Docker no está iniciado o no permite acceso.'; exit 1; }
docker compose version >/dev/null
test -f .env || { printf '%s\n' 'Copia .env.example a .env y completa sus valores privados.'; exit 1; }
printf '%s\n' 'Validando configuración sin mostrar valores privados…'
docker compose config --quiet
docker compose build
docker compose run --rm --no-deps api npm test
docker compose up -d --wait --wait-timeout 180
docker compose ps
docker compose exec -T api node --input-type=module -e '
const r = await fetch("http://localhost:3000/api/salud");
if (!r.ok || (await r.json()).ok !== true) process.exit(1);
console.log("API y PostgreSQL responden correctamente.");'
docker compose exec -T web wget -q -O /dev/null http://localhost/api/salud
docker compose exec -T web wget -q -O /dev/null http://localhost/panel.html
printf '%s\n' 'Chequeo automático aprobado. Abre http://localhost:8080 y sigue COMPROBACIONES.md.' 'No se borraron datos ni se detuvieron los servicios.'