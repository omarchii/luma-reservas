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
const imagen = 'luma-e2e-hora:1.65.1';
const salida = path.join(raiz, 'test-results-hora');
mkdirSync(salida, { recursive: true });

const docker = (args, opciones = {}) => spawnSync('docker', args, { stdio: 'inherit', ...opciones });

if (docker(['info'], { stdio: 'ignore' }).status !== 0) {
  console.error('Docker no responde: enciende Docker Desktop y vuelve a correrlo.');
  process.exit(1);
}
// Con caché: solo tarda la primera vez o si cambia el Dockerfile.
const build = docker(['build', '-q', '-t', imagen, path.join(__dirname, 'e2e-hora')]);
if (build.status !== 0) process.exit(build.status ?? 1);

const run = docker([
  'run', '--rm', '--init', '--ipc=host',
  '--name', `luma-e2e-hora-${carpeta}-${Date.now()}`,
  // El código, de solo lectura; los resultados salen a test-results-hora/.
  '-v', `${raiz}:/src:ro`,
  '-v', `${salida}:/salida`,
  // Las dependencias de Linux se guardan entre corridas, una carpeta por worktree.
  '-v', 'luma-e2e-hora-pnpm:/pnpm-store',
  '-v', `luma-e2e-hora-nm-${carpeta}:/app/node_modules`,
  imagen, hora, ...argumentos,
]);
process.exit(run.status ?? 1);
