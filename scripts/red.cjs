/* eslint-disable @typescript-eslint/no-require-imports -- script de Node suelto, sin TypeScript */
// La red de la base compartida: pnpm red panel|alumna [--base]. Corre las capturas en el contenedor de
// test:e2e:hora a la hora fija RED_HORA y las compara con fidelidad/base (con --base, las guarda como base).
const { spawnSync } = require('node:child_process');
const { cpSync, existsSync, rmSync } = require('node:fs');
const path = require('node:path');

const RED_HORA = process.env.RED_HORA ?? '2026-12-09 11:00';
const [cual, bandera] = process.argv.slice(2);
const PROYECTOS = {
  panel: ['--project=preparar', '--project=computadora', '--project=telefono', 'capturas-panel'],
  alumna: ['--project=alumna-preparar', '--project=alumna-telefono', '--project=alumna-computadora', 'capturas'],
};
if (!PROYECTOS[cual]) {
  console.error('Uso: pnpm red panel|alumna [--base]');
  process.exit(2);
}
const raiz = path.resolve(__dirname, '..');
const salida = path.join(raiz, 'test-results-hora', 'fidelidad');
const destino = path.join(raiz, 'fidelidad', bandera === '--base' ? 'base' : 'despues', cual);
const env = { ...process.env, CAPTURAS: '1', TRES_PUNTOS: '1' };
const corrida = spawnSync('node', [path.join(__dirname, 'e2e-hora.cjs'), RED_HORA, ...PROYECTOS[cual]], { stdio: 'inherit', env });
if (corrida.status !== 0) process.exit(corrida.status ?? 1);
if (!existsSync(salida)) {
  console.error('El contenedor no dejó capturas en test-results-hora/fidelidad.');
  process.exit(1);
}
rmSync(destino, { recursive: true, force: true });
cpSync(salida, destino, { recursive: true });
if (bandera === '--base') process.exit(0);
const base = path.join(raiz, 'fidelidad', 'base', cual);
const cmp = spawnSync('npx', ['tsx', path.join(__dirname, 'comparar-capturas.ts'), base, destino, path.join(raiz, 'fidelidad', 'despues-diff', cual)], { stdio: 'inherit', shell: true });
process.exit(cmp.status ?? 1);
