#!/usr/bin/env bash
# Empaca y cifra las fotos de un grupo de la red para subirlas como artefacto (.github/workflows/red.yml, «Empacar las
# fotos que cambiaron»). El repo es público y sus artefactos los baja cualquiera: aquí sale solo un archivo cifrado, sin
# nombres de foto en claro. Se abre en la computadora con pnpm red:fotos <id de corrida> (scripts/red-fotos.cjs).
#
# Uso: LLAVE=<llave> bash scripts/red-empacar.sh <salida.enc> <antes> <nuevo> <lista> <resumen> [diferencias]
#   <antes>, <nuevo>  carpetas de capturas (test-results-hora/fidelidad-<lado>) de cada commit
#   <lista>           una ruta de foto por renglón, relativa a esas carpetas; se toma la versión de cada lado que exista
#                     (una que falta solo tiene antes; una que sobra, solo nuevo)
#   <resumen>         texto que va dentro del paquete como resumen.txt (la etiqueta del grupo y la salida de comparar)
#   [diferencias]     carpeta de imágenes de diferencias de comparar-capturas.ts; va entera si existe
#
# El paquete, por dentro: resumen.txt, antes/<ruta>, nuevo/<ruta> y diferencias/<ruta>-diff.png.
# El cifrado es el de openssl enc (AES-256-CBC, PBKDF2-SHA256 de 200000 vueltas, con sal): la llave va por la variable
# LLAVE, nunca en la línea de comandos. Imprime cuántas fotos empacó.
set -euo pipefail

if [ "$#" -lt 5 ]; then
  echo "Uso: LLAVE=<llave> bash scripts/red-empacar.sh <salida.enc> <antes> <nuevo> <lista> <resumen> [diferencias]" >&2
  exit 2
fi
salida=$1 antes=$2 nuevo=$3 lista=$4 resumen=$5 diferencias=${6:-}
if [ -z "${LLAVE:-}" ]; then
  echo "Falta la llave (variable LLAVE): no se empaca nada sin cifrar." >&2
  exit 2
fi

claro=$(mktemp -d)
trap 'rm -rf "$claro"' EXIT
cp "$resumen" "$claro/resumen.txt"

fotos=0
while IFS= read -r ruta || [ -n "$ruta" ]; do
  ruta=${ruta%$'\r'}
  # Solo rutas relativas dentro de las carpetas de capturas.
  case "$ruta" in '' | /* | *..*) continue ;; esac
  for lado in antes nuevo; do
    if [ "$lado" = antes ]; then origen=$antes; else origen=$nuevo; fi
    if [ -f "$origen/$ruta" ] && [ ! -e "$claro/$lado/$ruta" ]; then
      mkdir -p "$(dirname "$claro/$lado/$ruta")"
      cp "$origen/$ruta" "$claro/$lado/$ruta"
      fotos=$((fotos + 1))
    fi
  done
done < "$lista"

if [ -n "$diferencias" ] && [ -d "$diferencias" ]; then
  mkdir -p "$claro/diferencias"
  cp -R "$diferencias/." "$claro/diferencias/"
  fotos=$((fotos + $(find "$claro/diferencias" -name '*.png' | wc -l)))
fi

mkdir -p "$(dirname "$salida")"
tar -czf - -C "$claro" . | openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -md sha256 -salt -pass env:LLAVE -out "$salida"
echo "$fotos"
