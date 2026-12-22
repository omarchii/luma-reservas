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
// Con RED_FILA (lo pone pnpm red: f1, f2… o «instalar»), el contenedor es una fila de la red: su salida va a
// test-results-hora/<fila> y pnpm red ya revisó que nadie más corre. Con RED_IMAGEN_LISTA=1, pnpm red ya preparó la imagen.
const imagenLista = process.env.RED_IMAGEN_LISTA === '1';
const memoria = process.env.RED_MEMORIA ?? '';
if (memoria && !/^\d+(\.\d+)?[kmg]?$/i.test(memoria)) {
  console.error(`RED_MEMORIA no válida: «${memoria}» (por ejemplo 5g).`);
  process.exit(2);
}
const fila = process.env.RED_FILA ?? '';
if (fila && !/^[a-z0-9-]+$/.test(fila)) {
  console.error(`RED_FILA no válida: «${fila}».`);
  process.exit(2);
}
const salida = path.join(raiz, 'test-results-hora', fila);
mkdirSync(salida, { recursive: true });

const docker = (args, opciones = {}) => spawnSync('docker', args, { stdio: 'inherit', ...opciones });
const texto = (args) => spawnSync('docker', args, { encoding: 'utf8' }).stdout?.trim() ?? '';

if (docker(['info'], { stdio: 'ignore' }).status !== 0) {
  console.error('Docker no responde: enciende Docker Desktop y vuelve a correrlo.');
  process.exit(1);
}
// Dos a la vez de la misma carpeta compartirían node_modules y test-results-hora/ (las filas de la red las coordina pnpm red).
const corriendo = fila ? '' : texto(['ps', '-q', '--filter', `name=luma-e2e-hora-${carpeta}-`]);
if (corriendo) {
  console.error(`Ya corre una prueba a otra hora de esta carpeta (${corriendo.split('\n').join(', ')}). Espera a que termine o detenla con «docker stop <id>».`);
  process.exit(1);
}
if (imagenLista && !texto(['images', '-q', imagen])) {
  console.error(`No está la imagen ${imagen}: pnpm red la prepara antes de las filas.`);
  process.exit(1);
}
if (!imagenLista && !texto(['images', '-q', imagen])) console.log(`› Preparando la imagen ${imagen} (la primera vez baja unos 2 GB)…`);
// Con caché: solo tarda la primera vez o si cambia algo de scripts/e2e-hora/.
const build = imagenLista ? { status: 0 } : docker(['build', '-q', '--build-arg', `PLAYWRIGHT_VERSION=${version}`, '-t', imagen, path.join(__dirname, 'e2e-hora')]);
if (build.status !== 0) process.exit(build.status ?? 1);

const run = docker([
  'run', '--rm', '--init', '--ipc=host',
  '--name', `luma-e2e-hora-${carpeta}-${fila ? `${fila}-` : ''}${Date.now()}`,
  // Tope de memoria por contenedor (pnpm red): si uno se pasa, cae solo ese.
  // Sin swap: el que se pasa cae, en vez de alentar a todos.
  ...(memoria ? ['--memory', memoria, '--memory-swap', memoria] : []),
  // pnpm red cuenta las filas propias y las de otras carpetas por estas etiquetas, no por el nombre.
  '--label', `luma.carpeta=${carpeta}`, ...(fila ? ['--label', `luma.fila=${fila}`] : []),
  // Las capturas (pnpm red): `-e NOMBRE` sin valor copia el del anfitrión, si lo tiene; si no, adentro no existe.
  '-e', 'CAPTURAS', '-e', 'CAPTURAS_INICIO', '-e', 'CAPTURAS_ESCENA_ACCESO', '-e', 'CAPTURAS_ESCENA_C15', '-e', 'TRES_PUNTOS', '-e', 'CAP_SALIDA', '-e', 'CAP_COMPU_ANCHO', '-e', 'CAP_CEL_ANCHO',
  // La escena de la compra (scripts/e2e-datos-escena-compra.ts): playwright.config.ts le da al servidor el simulado y su
  // llave, inventada adentro en cada corrida.
  '-e', 'E2E_ESCENA_COMPRA',
  // Las filas de la red: instalar una vez antes, y el informe json de cada fila.
  '-e', 'SOLO_INSTALAR', '-e', 'SIN_INSTALAR', '-e', 'PLAYWRIGHT_JSON_OUTPUT_FILE',
  // Las trazas de lo que falla (hora.yml las pide; playwright.config.ts, «trace»).
  '-e', 'E2E_TRAZAS',
  // El código, de solo lectura; los resultados salen a test-results-hora/.
  '-v', `${raiz}:/src:ro`,
  '-v', `${salida}:/salida`,
  // Las dependencias de Linux se guardan entre corridas, una carpeta por worktree.
  '-v', 'luma-e2e-hora-pnpm:/pnpm-store',
  '-v', `luma-e2e-hora-nm-${carpeta}:/app/node_modules`,
  // Cada fila de la red guarda lo que compila next dev (Turbopack lo guarda en .next): desde la segunda corrida las
  // páginas ya no se compilan en frío, que con tres servidores a la vez pasaba de los 5 s de un expect.
  ...(/^f\d+$/.test(fila) ? ['-v', `luma-e2e-hora-next-${carpeta}-${fila}:/app/.next`] : []),
  imagen, hora, ...argumentos,
]);
process.exit(run.status ?? 1);
