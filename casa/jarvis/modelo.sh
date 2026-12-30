#!/usr/bin/env bash
# Quién usa la gráfica del servidor. Solo cabe un modelo.
#   ./modelo.sh jarvis    el sin censura, para Jarvis; el becario se queda sin modelo y su cola espera
#   ./modelo.sh becario   el del becario; Jarvis lo comparte, más lento
#   ./modelo.sh           dice cuál está puesto
set -euo pipefail
cd "$(dirname "$0")"
BECARIO=becario-modelo-1
en_marcha() { [ "$(docker inspect -f '{{.State.Running}}' "$1" 2>/dev/null)" = true ]; }
sano() { # contenedor
  for _ in $(seq 1 90); do docker exec "$1" curl -sf http://127.0.0.1:8080/health >/dev/null 2>&1 && return; sleep 1; done
  echo "El modelo de $1 no arranca. Mira: docker logs --tail 30 $1" >&2; return 1
}
# Compose lee COMPOSE_FILE del .env, así que un «docker compose up» normal respeta lo elegido. Lo demás del .env no se toca
elegir() {
  touch .env; chmod 600 .env
  sed -i '/^COMPOSE_FILE=/d' .env
  [ "$1" = jarvis ] && echo "COMPOSE_FILE=docker-compose.yml:docker-compose.grafica.yml" >> .env
  return 0
}
case ${1:-} in
jarvis)
  if en_marcha $BECARIO; then
    if docker exec $BECARIO curl -sf http://127.0.0.1:8080/slots | grep -q '"is_processing": *true'; then
      echo "El becario está trabajando. Espera a que acabe o pausa su trabajo." >&2; exit 1
    fi
    docker stop $BECARIO >/dev/null
  fi
  elegir jarvis
  docker compose up -d
  sano jarvis-cabeza-1;;
becario)
  elegir becario
  docker compose up -d --remove-orphans
  docker start $BECARIO >/dev/null
  sano $BECARIO;;
"") ;;
*) sed -n '2,5p' "$0"; exit 1;;
esac
if en_marcha jarvis-cabeza-1; then echo "Puesto: el de Jarvis (sin censura)"; elif en_marcha $BECARIO; then echo "Puesto: el del becario"; else echo "Ninguno en marcha"; fi
