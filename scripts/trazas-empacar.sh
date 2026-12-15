#!/usr/bin/env bash
# Empaca y cifra lo que dejó Playwright de las pruebas que fallaron o tuvieron un «flaky» en un trabajo de navegador
# (.github/workflows/ci.yml y hora.yml, «Empacar las trazas»): los pasos de cada intento (pasos/*.txt, de
# scripts/playwright-pasos.ts), el error-context.md y, con E2E_TRAZAS=1, la traza. El repo es público y sus artefactos los
# baja cualquiera, y todo eso trae la página (datos de prueba, direcciones, cookies de las cuentas de prueba): sale solo un
# archivo cifrado. Se abre en la computadora con pnpm trazas <id de corrida> (scripts/trazas.cjs).
#
# Uso: LLAVE=<llave> bash scripts/trazas-empacar.sh <salida.enc> <carpeta de resultados>
#   <carpeta de resultados>  test-results (ci.yml) o test-results-hora (hora.yml)
#
# Solo entran las carpetas con una traza (trace.zip, trace-1.zip…), un error-context.md o los pasos (pasos/*.txt): las de
# un intento fallido o un reintento. Lo que deja una prueba que pasa (capturas suyas con info.outputPath) no entra, y si no
# hay nada de eso, no se empaca nada.
#
# Escribe en $GITHUB_OUTPUT (si existe) hay=1 o hay=0 y trazas=<cuántas>; imprime cuántas trazas empacó.
# El cifrado es el mismo de scripts/red-empacar.sh y con la misma llave (secreto RED_FOTOS_LLAVE): openssl enc
# AES-256-CBC, PBKDF2-SHA256 de 200000 vueltas, con sal. La llave va por la variable LLAVE, nunca en la línea de comandos.
set -euo pipefail

if [ "$#" -ne 2 ]; then
  echo "Uso: LLAVE=<llave> bash scripts/trazas-empacar.sh <salida.enc> <carpeta de resultados>" >&2
  exit 2
fi
salida=$1 resultados=$2
salir() { # $1 = hay, $2 = trazas
  if [ -n "${GITHUB_OUTPUT:-}" ]; then printf 'hay=%s\ntrazas=%s\n' "$1" "$2" >> "$GITHUB_OUTPUT"; fi
}

# Las carpetas de prueba con algo que mirar (una por intento: Playwright le suma -retry1 al reintento).
carpetas=()
if [ -d "$resultados" ]; then
  while IFS= read -r -d '' archivo; do
    carpetas+=("$(dirname "$archivo")")
  done < <(find "$resultados" -type f \( -name 'trace*.zip' -o -name 'error-context.md' -o -path '*/pasos/*.txt' \) -print0)
fi
if [ "${#carpetas[@]}" -eq 0 ]; then
  echo "Ninguna prueba falló ni se reintentó: nada que empacar."
  salir 0 0
  exit 0
fi
mapfile -t carpetas < <(printf '%s\n' "${carpetas[@]}" | sort -u)

LLAVE=${LLAVE:-}
while [ "${LLAVE%$'\n'}" != "$LLAVE" ] || [ "${LLAVE%$'\r'}" != "$LLAVE" ]; do
  LLAVE=${LLAVE%$'\n'}
  LLAVE=${LLAVE%$'\r'}
done
export LLAVE
if [ -z "$LLAVE" ]; then
  echo "::warning::Hay pruebas que fallaron, pero falta el secreto RED_FOTOS_LLAVE: sus pasos y trazas no se suben (nunca van sin cifrar)."
  salir 0 0
  exit 0
fi

claro=$(mktemp -d)
trap 'rm -rf "$claro"' EXIT
for c in "${carpetas[@]}"; do
  # Solo archivos normales: un enlace no entra (red-fotos.cjs rechaza el paquete si trae uno).
  destino="$claro/$(basename "$c")"
  mkdir -p "$destino"
  find "$c" -maxdepth 1 -type f -exec cp {} "$destino/" \;
done
# El registro de la corrida (qué falló) ya está en GitHub; aquí, la lista de lo que trae el paquete.
(cd "$claro" && find . -type f | sort) > "$claro/contenido.txt"
trazas=$(find "$claro" -type f -name 'trace*.zip' | wc -l | tr -d ' ')

mkdir -p "$(dirname "$salida")"
tar -czf - -C "$claro" . | openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -md sha256 -salt -pass env:LLAVE -out "$salida"
pasos=$(find "$claro" -type f -path "*/pasos/*.txt" | wc -l | tr -d " ")
echo "Empacados $pasos intentos con sus pasos y $trazas trazas ($(du -h "$salida" | cut -f1) cifrado)."
salir 1 "$trazas"
