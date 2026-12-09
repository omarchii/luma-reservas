/* eslint-disable @typescript-eslint/no-require-imports -- script de Node suelto, sin TypeScript */
// La red de la base compartida: pnpm red panel|alumna [--base [--forzar]]. Corre las capturas en el contenedor de
// test:e2e:hora a la hora fija RED_HORA y las compara con fidelidad/base (con --base, las guarda como base).
// Una base que ya existe no se rehace sin --forzar. Junto a la base queda COMMIT.txt (de qué commit salió y si había
// cambios sin commit), y cada comparación lo dice. Siempre se compara en estricto, punto por punto.
const { execFileSync, spawnSync } = require('node:child_process');
const { cpSync, existsSync, readFileSync, rmSync, writeFileSync } = require('node:fs');
const path = require('node:path');

const RED_HORA = process.env.RED_HORA ?? '2026-12-09 11:00';
const [cual, ...banderas] = process.argv.slice(2);
const esBase = banderas.includes('--base');
const forzar = banderas.includes('--forzar');
const PROYECTOS = {
  panel: ['--project=preparar', '--project=computadora', '--project=telefono', 'capturas-panel'],
  alumna: ['--project=alumna-preparar', '--project=alumna-telefono', '--project=alumna-computadora', 'capturas'],
};
if (!Object.hasOwn(PROYECTOS, cual ?? '') || banderas.some((b) => b !== '--base' && b !== '--forzar') || (forzar && !esBase)) {
  console.error('Uso: pnpm red panel|alumna [--base [--forzar]]');
  process.exit(2);
}
const raiz = path.resolve(__dirname, '..');
const base = path.join(raiz, 'fidelidad', 'base', cual);
if (esBase && existsSync(base) && !forzar) {
  console.error(`Ya hay una base en fidelidad/base/${cual}. Para rehacerla: pnpm red ${cual} --base --forzar`);
  process.exit(2);
}
if (!esBase && !existsSync(base)) {
  console.error(`No hay base en fidelidad/base/${cual}. Sácala primero: pnpm red ${cual} --base`);
  process.exit(2);
}
// De qué commit sale la corrida: se lee antes de correr, por si alguien hace commit o edita mientras tanto.
const git = (...args) => execFileSync('git', ['-C', raiz, ...args], { encoding: 'utf8' }).trim();
const origen = `${git('rev-parse', 'HEAD')}\n${git('status', '--porcelain') !== '' ? 'con cambios sin commit' : 'sin cambios sin commit'}\n`;
const salida = path.join(raiz, 'test-results-hora', 'fidelidad');
const destino = esBase ? base : path.join(raiz, 'fidelidad', 'despues', cual);
// Sin CAP_SALIDA: la red siempre deja las capturas donde las busca.
const env = { ...process.env, CAPTURAS: '1', TRES_PUNTOS: '1' };
delete env.CAP_SALIDA;
const corrida = spawnSync(process.execPath, [path.join(__dirname, 'e2e-hora.cjs'), RED_HORA, ...PROYECTOS[cual]], { stdio: 'inherit', env });
if (corrida.status !== 0) process.exit(corrida.status ?? 1);
if (!existsSync(salida)) {
  console.error('El contenedor no dejó capturas en test-results-hora/fidelidad.');
  process.exit(1);
}
rmSync(destino, { recursive: true, force: true });
cpSync(salida, destino, { recursive: true });
if (esBase) {
  writeFileSync(path.join(base, 'COMMIT.txt'), origen);
  process.exit(0);
}
const commit = path.join(base, 'COMMIT.txt');
console.log(`Base de ${cual}: ${existsSync(commit) ? readFileSync(commit, 'utf8').trim().replace(/\n/g, ', ') : 'sin COMMIT.txt'}`);
const diferencias = path.join(raiz, 'fidelidad', 'despues-diff', cual);
rmSync(diferencias, { recursive: true, force: true });
const cmp = spawnSync(process.execPath, [require.resolve('tsx/cli'), path.join(__dirname, 'comparar-capturas.ts'), base, destino, diferencias], {
  stdio: 'inherit',
  env: { ...process.env, TOLERANTE: '0', MAX_PIXELES: '0' },
});
process.exit(cmp.status ?? 1);
