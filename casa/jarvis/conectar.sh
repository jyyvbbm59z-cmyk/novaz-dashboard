#!/usr/bin/env bash
# Prepara Jarvis para que la app publicada lo use a través del túnel de Cloudflare. Se lanza en el servidor, en ~/jarvis.
#   ./conectar.sh NOMBRE_DEL_CONTENEDOR_CLOUDFLARED
set -euo pipefail
cd "$(dirname "$0")"
TUNEL=${1:?Falta el contenedor del túnel. Míralo con: docker ps --filter ancestor=cloudflare/cloudflared}
docker inspect "$TUNEL" >/dev/null
umask 077
touch .env
if ! grep -q '^JARVIS_CLAVE=.' .env; then
	sed -i '/^JARVIS_CLAVE=$/d' .env
	echo "JARVIS_CLAVE=$(openssl rand -hex 32)" >>.env
fi
chmod 600 .env
docker compose up -d
# El túnel tiene que ver a Jarvis por la red interna: no se abre ningún puerto
docker network inspect becario_default --format '{{range .Containers}}{{println .Name}}{{end}}' | grep -qx "$TUNEL" || docker network connect becario_default "$TUNEL"
cat <<FIN

Hecho en el servidor. Faltan dos cosas en Cloudflare:

1. Zero Trust → Redes → Túneles → tu túnel → Nombre de host público → Añadir
     Subdominio: el que quieras (por ejemplo jarvis)     Servicio: HTTP   jarvis:8092

2. Workers → novaz-dashboard → Configuración → Variables y secretos → Añadir
     JARVIS_URL     https:// y el nombre del paso 1
     JARVIS_CLAVE   (como secreto)  $(grep '^JARVIS_CLAVE=' .env | cut -d= -f2-)

No enseñes esa clave a nadie. Para cambiarla: borra su línea de ~/jarvis/.env y repite todo.
FIN
