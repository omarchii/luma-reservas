/* eslint-disable @typescript-eslint/no-require-imports -- script de Node suelto, sin TypeScript */
// Las pruebas de navegador «como si fuera» otra hora: pnpm test:e2e:hora "2026-12-05 22:30" [argumentos de playwright].
// La hora es de Cancún. Corre en un contenedor de Linux (Docker) con libfaketime: el servidor, PGlite y Chromium ven
// esa hora y el reloj sigue corriendo desde ahí. Sirve para los casos que dependen del día o la hora (sábado de noche,
// domingo, fin de mes) sin esperar a que lleguen. Necesita Docker Desktop encendido. README, «Pruebas a otra hora».
const { spawnSync } = require('node:child_process');
const { mkdirSync } = require('node:fs');
const path = require('node:path');

const [hora, ...argumentos] = process.argv.slice(2);
if (!hora || !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2})?$/.test(hora)) {
  console.error('Uso: pnpm test:e2e:hora "2026-12-05 22:30" [argumentos de playwright test]  (hora de Cancún)');
  process.exit(2);
}

const raiz = path.resolve(__dirname, '..');
const carpeta = path.basename(raiz).toLowerCase().replace(/[^a-z0-9_.-]/g, '-');
// La imagen trae el Chromium de la versión de Playwright que tiene instalada el proyecto.
const version = require(path.join(raiz, 'node_modules/@playwright/test/package.json')).version;
const imagen = `luma-e2e-hora:${version}`;
const salida = path.join(raiz, 'test-results-hora');
mkdirSync(salida, { recursive: true });

const docker = (args, opciones = {}) => spawnSync('docker', args, { stdio: 'inherit', ...opciones });
const texto = (args) => spawnSync('docker', args, { encoding: 'utf8' }).stdout?.trim() ?? '';

if (docker(['info'], { stdio: 'ignore' }).status !== 0) {
  console.error('Docker no responde: enciende Docker Desktop y vuelve a correrlo.');
  process.exit(1);
}
// Dos a la vez de la misma carpeta compartirían node_modules y test-results-hora/.
const corriendo = texto(['ps', '-q', '--filter', `name=luma-e2e-hora-${carpeta}-`]);
if (corriendo) {
  console.error(`Ya corre una prueba a otra hora de esta carpeta (${corriendo.split('\n').join(', ')}). Espera a que termine o detenla con «docker stop <id>».`);
  process.exit(1);
}
if (!texto(['images', '-q', imagen])) console.log(`› Preparando la imagen ${imagen} (la primera vez baja unos 2 GB)…`);
// Con caché: solo tarda la primera vez o si cambia algo de scripts/e2e-hora/.
const build = docker(['build', '-q', '--build-arg', `PLAYWRIGHT_VERSION=${version}`, '-t', imagen, path.join(__dirname, 'e2e-hora')]);
if (build.status !== 0) process.exit(build.status ?? 1);

const run = docker([
  'run', '--rm', '--init', '--ipc=host',
  '--name', `luma-e2e-hora-${carpeta}-${Date.now()}`,
  // Las capturas (pnpm red): `-e NOMBRE` sin valor copia el del anfitrión, si lo tiene; si no, adentro no existe.
  '-e', 'CAPTURAS', '-e', 'TRES_PUNTOS', '-e', 'CAP_SALIDA', '-e', 'CAP_COMPU_ANCHO', '-e', 'CAP_CEL_ANCHO',
  // El código, de solo lectura; los resultados salen a test-results-hora/.
  '-v', `${raiz}:/src:ro`,
  '-v', `${salida}:/salida`,
  // Las dependencias de Linux se guardan entre corridas, una carpeta por worktree.
  '-v', 'luma-e2e-hora-pnpm:/pnpm-store',
  '-v', `luma-e2e-hora-nm-${carpeta}:/app/node_modules`,
  imagen, hora, ...argumentos,
]);
process.exit(run.status ?? 1);
