#!/usr/bin/env bash
# Corre un comando «a otra hora» (hora de Cancún) con libfaketime; el reloj sigue corriendo desde esa hora, igual que en
# correr.sh. Sirve fuera del contenedor de las pruebas de navegador (la CI, scripts/siembra-barrido.cjs).
# Uso: bash scripts/e2e-hora/a-la-hora.sh "2026-12-22 20:30" <comando…>
# ZONA: zona del proceso (por omisión America/Cancun). La hora pedida siempre es de Cancún; con ZONA=UTC el proceso
# corre en UTC, como en Railway, a ese mismo instante.
# LIBFAKETIME: ruta de libfaketime.so.1 (por omisión, la de la imagen; en la CI la deja scripts/e2e-hora/libfaketime.sh).
# Los valores del reloj son los del Dockerfile y de correr.sh de esta carpeta: si cambian allá, cambian aquí.
set -euo pipefail

HORA="${1:-}"
if [ -z "$HORA" ] || [ "$#" -lt 2 ]; then
  echo "Uso: a-la-hora.sh \"2026-12-22 20:30\" <comando…>  (hora de Cancún)" >&2
  exit 2
fi
shift

# La misma expresión que scripts/e2e-hora.cjs.
if ! [[ "$HORA" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}\ [0-9]{2}:[0-9]{2}(:[0-9]{2})?$ ]]; then
  echo "No entiendo la hora «$HORA». Escríbela como «2026-12-05 22:30» (hora de Cancún)." >&2
  exit 2
fi
if ! OBJETIVO=$(TZ=America/Cancun date -d "$HORA" +%s 2>/dev/null); then
  echo "No entiendo la hora «$HORA». Escríbela como «2026-12-05 22:30» (hora de Cancún)." >&2
  exit 2
fi

LIBRERIA="${LIBFAKETIME:-/usr/lib/x86_64-linux-gnu/faketime/libfaketime.so.1}"
if [ ! -f "$LIBRERIA" ]; then
  echo "No encuentro libfaketime en $LIBRERIA. En la CI se deja con scripts/e2e-hora/libfaketime.sh y se pasa en LIBFAKETIME." >&2
  exit 1
fi
# Ruta absoluta: con una relativa, cada proceso hijo (otra carpeta) la buscaría desde la suya y, si no la encuentra,
# ld.so solo avisa y sigue con la hora real.
LIBRERIA="$(cd "$(dirname "$LIBRERIA")" && pwd)/$(basename "$LIBRERIA")"

# El desfase se calcula justo antes de lanzar, para que el comando empiece a la hora pedida.
DESFASE=$(( OBJETIVO - $(date +%s) ))
if [ "$DESFASE" -ge 0 ]; then export FAKETIME="+${DESFASE}"; else export FAKETIME="${DESFASE}"; fi
export TZ="${ZONA:-America/Cancun}"
export FAKETIME_DONT_FAKE_MONOTONIC=1
export FAKETIME_FORCE_MONOTONIC_FIX=0
export FAKETIME_DONT_RESET=1
export NO_FAKE_STAT=1
export LD_PRELOAD="$LIBRERIA"

# Que el reloj sí se movió: si la librería no se cargó, el comando correría en silencio a la hora real.
AHORA=$(date +%s)
DIFERENCIA=$(( AHORA - OBJETIVO ))
if [ "${DIFERENCIA#-}" -ge 120 ]; then
  echo "libfaketime no se cargó: pedí ${HORA} (Cancún) y el reloj marca $(date '+%Y-%m-%d %H:%M:%S') (librería: $LIBRERIA)." >&2
  exit 1
fi
exec "$@"
