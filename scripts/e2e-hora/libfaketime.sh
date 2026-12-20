#!/usr/bin/env bash
# Deja libfaketime.so.1 en <carpeta> para correr algo «a otra hora» (scripts/e2e-hora/a-la-hora.sh) en la máquina de la CI,
# sin construir la imagen de Docker. Si ya está, no hace nada.
# Es el mismo paquete de Ubuntu noble que instala el Dockerfile de esta carpeta (faketime 0.9.10-2.1): trae el mismo
# libfaketime.so.1, byte por byte. Se baja por http porque el espejo de las máquinas de GitHub no sirve https; no importa,
# el sha256 de abajo protege el archivo. Al cambiar de versión, se cambian el nombre y el sha256 juntos.
# Uso: bash scripts/e2e-hora/libfaketime.sh <carpeta>
set -euo pipefail

CARPETA="${1:-}"
if [ -z "$CARPETA" ]; then
  echo "Uso: libfaketime.sh <carpeta>" >&2
  exit 2
fi

PAQUETE="libfaketime_0.9.10-2.1_amd64.deb"
SHA256="25fc8987f1f700c58603f68edd93ac03a1b7dea35da1e84509f29f444d5b11e9"
ESPEJOS=(
  "http://azure.archive.ubuntu.com/ubuntu/pool/universe/f/faketime"
  "http://archive.ubuntu.com/ubuntu/pool/universe/f/faketime"
)

if [ -f "$CARPETA/libfaketime.so.1" ]; then
  echo "libfaketime ya está en $CARPETA/libfaketime.so.1"
  exit 0
fi

TEMPORAL=$(mktemp -d)
trap 'rm -rf "$TEMPORAL"' EXIT

BAJADO=0
for espejo in "${ESPEJOS[@]}"; do
  if curl --fail --silent --show-error --retry 3 --max-time 30 -o "$TEMPORAL/$PAQUETE" "$espejo/$PAQUETE"; then
    BAJADO=1
    break
  fi
  echo "No se pudo bajar de $espejo; se prueba con el siguiente." >&2
done
if [ "$BAJADO" -ne 1 ]; then
  echo "No se pudo bajar $PAQUETE de ningún espejo de Ubuntu." >&2
  exit 1
fi

CALCULADO=$(sha256sum "$TEMPORAL/$PAQUETE" | cut -d' ' -f1)
if [ "$CALCULADO" != "$SHA256" ]; then
  echo "El sha256 de $PAQUETE no coincide (esperado $SHA256, salió $CALCULADO). No se usa." >&2
  exit 1
fi

dpkg-deb -x "$TEMPORAL/$PAQUETE" "$TEMPORAL/abierto"
mkdir -p "$CARPETA"
cp "$TEMPORAL/abierto/usr/lib/x86_64-linux-gnu/faketime/libfaketime.so.1" "$CARPETA/libfaketime.so.1"
echo "libfaketime listo en $CARPETA/libfaketime.so.1"
