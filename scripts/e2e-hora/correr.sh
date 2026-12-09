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
# Si a la vez corre `pnpm test:e2e` en el worktree, algún archivo puede cambiar mientras se lee: eso no detiene la
# copia (tar sale con 1 y avisa); un error de verdad (2) sí.
set +e
tar --exclude=./node_modules --exclude=./.next --exclude='./.pglite*' --exclude='./.fotos*' --exclude=./test-results \
  --exclude=./test-results-hora --exclude=./playwright-report --exclude='./.publicar-simulado*' \
  --exclude=./tests/e2e/.auth --exclude=./tests/e2e/fixtures --exclude=./.git --exclude=./fidelidad \
  --warning=no-file-changed --warning=no-file-removed --ignore-failed-read -cf - . | (cd /app && tar -xf -)
ESTADOS=("${PIPESTATUS[@]}")
set -e
if [ "${ESTADOS[0]}" -gt 1 ] || [ "${ESTADOS[1]}" -ne 0 ]; then
  echo "No se pudo copiar el código (tar: ${ESTADOS[*]})." >&2
  exit 1
fi
cd /app

# Las filas de la red (pnpm red) instalan una sola vez, en un contenedor aparte (SOLO_INSTALAR=1), y luego
# arrancan sin instalar (SIN_INSTALAR=1): comparten el volumen de node_modules y no deben instalar a la vez.
if [ "${SIN_INSTALAR:-}" != 1 ]; then
  echo "› Instalando dependencias de Linux (se guardan entre corridas)…"
  pnpm config set store-dir /pnpm-store >/dev/null
  pnpm install --frozen-lockfile --reporter=silent --config.confirmModulesPurge=false
fi
if [ "${SOLO_INSTALAR:-}" = 1 ]; then exit 0; fi

# El desfase se calcula justo antes de arrancar, para que la corrida empiece a la hora pedida. Todos los procesos
# (Playwright, el servidor con PGlite y Chromium) heredan el mismo: ven la misma hora y el reloj sigue corriendo.
DESFASE=$(( OBJETIVO - $(date +%s) ))
if [ "$DESFASE" -ge 0 ]; then export FAKETIME="+${DESFASE}"; else export FAKETIME="${DESFASE}"; fi
export LD_PRELOAD=/usr/lib/x86_64-linux-gnu/faketime/libfaketime.so.1
echo "› Hora de las pruebas: $(date '+%Y-%m-%d %H:%M:%S %Z') (desfase ${FAKETIME} s)"

# Los resultados van directo a /salida (test-results-hora/ del worktree). fidelidad/ no se copia de /src (arriba): la
# base y las capturas de antes no entran, y lo que se saca afuera es solo de esta corrida.
find /salida -mindepth 1 -delete 2>/dev/null || true
# Sin exec: al terminar se copian las capturas (fidelidad/) a /salida para que la red las compare afuera.
# Playwright va en segundo plano y el script lo espera: Ctrl+C y `docker stop` (que --init le manda a este script)
# se le pasan con el trap, y él corta y cierra el servidor. Sin set -e: si fallan las pruebas, igual se copia.
set +e
./node_modules/.bin/playwright test --output /salida "$@" &
HIJO=$!
trap 'kill -INT "$HIJO" 2>/dev/null' INT
trap 'kill -TERM "$HIJO" 2>/dev/null' TERM
wait "$HIJO"
estado=$?
# Una señal corta el wait antes de que Playwright termine de cerrar: se le sigue esperando.
while kill -0 "$HIJO" 2>/dev/null; do
  wait "$HIJO"
  estado=$?
done
if [ -d fidelidad ]; then cp -r fidelidad /salida/fidelidad; fi
exit $estado
