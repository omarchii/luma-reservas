// scripts/comparar-capturas.ts
// Uso: pnpm capturas:comparar <carpeta-antes> <carpeta-después> [carpeta-diferencias]
// Compara, punto por punto, cada .png de <antes> (y sus subcarpetas) con el del mismo nombre en <después>.
// Es la red de la base compartida (inventario-base-compartida-2026-12-06.md, §8): los pasos que no cambian
// la apariencia deben dar 0 píxeles distintos en la alumna y en el panel.
// Por cada captura distinta deja <diferencias>/<ruta>-diff.png (por omisión, <después>-diff). Sale con 1 si
// alguna captura cambió, falta o sobra. MAX_PIXELES (0 por omisión) tolera esa cantidad de píxeles distintos.
// Por omisión es estricto: cualquier diferencia de color cuenta, también en los bordes suavizados de las letras
// (threshold 0 e includeAA). TOLERANTE=1 vuelve al umbral de pixelmatch (0.1, sin bordes suavizados), que deja pasar
// cambios chicos de color: solo para mirar, nunca para dar por buena una tarea.
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';

const [antes, despues, salidaArg] = process.argv.slice(2);
if (!antes || !despues) {
  console.error('Uso: pnpm capturas:comparar <carpeta-antes> <carpeta-después> [carpeta-diferencias]');
  process.exit(2);
}
const A = resolve(antes);
const B = resolve(despues);
const SALIDA = resolve(salidaArg ?? `${despues.replace(/[\\/]+$/, '')}-diff`);
const MAX = Number(process.env.MAX_PIXELES ?? 0);
const OPCIONES = process.env.TOLERANTE === '1' ? { threshold: 0.1 } : { threshold: 0, includeAA: true };

/** Los .png de `raiz` y sus subcarpetas, con su ruta desde `raiz` (por ejemplo, `390/inicio.png`). */
function pngs(raiz: string, dir = raiz): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return pngs(raiz, p);
    return n.endsWith('.png') ? [relative(raiz, p)] : [];
  });
}

const deA = pngs(A);
const deB = new Set(pngs(B));
if (!deA.length) {
  console.error(`No hay capturas en ${A}`);
  process.exit(2);
}

const distintas: string[] = [];
const faltan: string[] = [];
for (const ruta of deA.sort()) {
  if (!deB.delete(ruta)) {
    faltan.push(ruta);
    continue;
  }
  const a = PNG.sync.read(readFileSync(join(A, ruta)));
  const b = PNG.sync.read(readFileSync(join(B, ruta)));
  if (a.width !== b.width || a.height !== b.height) {
    distintas.push(`${ruta}: cambió de tamaño (${a.width}×${a.height} → ${b.width}×${b.height})`);
    continue;
  }
  const diff = new PNG({ width: a.width, height: a.height });
  const n = pixelmatch(a.data, b.data, diff.data, a.width, a.height, OPCIONES);
  if (n > MAX) {
    const destino = join(SALIDA, ruta.replace(/\.png$/, '-diff.png'));
    mkdirSync(dirname(destino), { recursive: true });
    writeFileSync(destino, PNG.sync.write(diff));
    distintas.push(`${ruta}: ${n} píxeles distintos (${((n / (a.width * a.height)) * 100).toFixed(3)} %)`);
  }
}
const sobran = [...deB].sort();

const total = deA.length;
console.log(`${total} capturas en ${relative(process.cwd(), A) || A}; iguales: ${total - distintas.length - faltan.length}.`);
for (const d of distintas) console.log(`  distinta  ${d}`);
for (const f of faltan) console.log(`  falta     ${f}`);
for (const s of sobran) console.log(`  sobra     ${s}`);
if (distintas.length) console.log(`Diferencias en ${relative(process.cwd(), SALIDA) || SALIDA}`);
process.exit(distintas.length || faltan.length || sobran.length ? 1 : 0);
