#!/usr/bin/env bash
# Dentro del contenedor (scripts/e2e-hora.cjs). $1 es la hora de Cancún («2026-12-05 22:30»); lo demás va a
# `playwright test`. El código llega de solo lectura en /src y se copia a /app: la base, las fotos y la sesión
# guardada de las pruebas no tocan la carpeta del worktree ni chocan con otras sesiones.
set -euo pipefail

HORA="$1"
shift

# date -d entiende la hora con la zona del contenedor (TZ=America/Cancun).
if ! OBJETIVO=$(date -d "$HORA" +%s 2>/dev/null); then
  echo "No entiendo la hora «$HORA». Escríbela como «2026-12-05 22:30» (hora de Cancún)." >&2
  exit 2
fi

echo "› Copiando el código (sin node_modules ni lo que generan las pruebas)…"
cd /src
tar --exclude=./node_modules --exclude=./.next --exclude='./.pglite*' --exclude='./.fotos*' --exclude=./test-results \
  --exclude=./test-results-hora --exclude=./tests/e2e/.auth --exclude=./tests/e2e/fixtures --exclude=./.git \
  -cf - . | (cd /app && tar -xf -)
cd /app

echo "› Instalando dependencias de Linux (se guardan entre corridas)…"
pnpm config set store-dir /pnpm-store >/dev/null
pnpm install --frozen-lockfile --reporter=silent

# El desfase se calcula justo antes de arrancar, para que la corrida empiece a la hora pedida. Todos los procesos
# (Playwright, el servidor con PGlite y Chromium) heredan el mismo: ven la misma hora y el reloj sigue corriendo.
DESFASE=$(( OBJETIVO - $(date +%s) ))
if [ "$DESFASE" -ge 0 ]; then export FAKETIME="+${DESFASE}"; else export FAKETIME="${DESFASE}"; fi
export LD_PRELOAD=/usr/lib/x86_64-linux-gnu/faketime/libfaketime.so.1
echo "› Hora de las pruebas: $(date '+%Y-%m-%d %H:%M:%S %Z') (desfase ${FAKETIME} s)"

set +e
pnpm exec playwright test "$@"
CODIGO=$?
set -e

unset LD_PRELOAD FAKETIME
rm -rf /salida/* 2>/dev/null || true
if [ -d test-results ]; then cp -r test-results/. /salida/; fi
exit "$CODIGO"
