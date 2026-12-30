#!/usr/bin/env bash
# Prueba Jarvis en este ordenador, con los datos locales y la IA del servidor de casa.
set -euo pipefail
cd "$(dirname "$0")/../.."
SERVIDOR=${SERVIDOR:?Di cuál es el servidor: SERVIDOR=usuario@direccion $0}
ssh -o BatchMode=yes "$SERVIDOR" 'cd ~/jarvis && docker compose up -d'
ssh -o BatchMode=yes -o ExitOnForwardFailure=yes -N -L 8092:127.0.0.1:8092 "$SERVIDOR" &
trap 'kill $!' EXIT
npm run db:migrate:local
JARVIS_URL=http://127.0.0.1:8092 npm run dev
