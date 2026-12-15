/* eslint-disable @typescript-eslint/no-require-imports -- script de Node suelto, sin TypeScript */
// Baja y descifra las trazas de Playwright que la CI (.github/workflows/ci.yml) o hora.yml subieron cifradas: solo hay de
// los trabajos de navegador donde una prueba falló o salió «flaky» (scripts/trazas-empacar.sh).
//
// Uso: pnpm trazas <id de corrida> [--llave <archivo>] [--destino <carpeta>]
//      pnpm trazas --archivo <ruta.enc> [--llave <archivo>] [--destino <carpeta>]   (un paquete local, sin gh)
//
// Con <id> baja los artefactos trazas-* de esa corrida con gh y deja cada uno en fidelidad/trazas-ci/<id>/<artefacto>/: pasos/
// (un .txt por intento que falló o se reintentó; donde se quedó lleva ✘), una carpeta por prueba con su
// error-context.md y, si la corrida grabó trazas (E2E_TRAZAS=1), su trace.zip (el reintento termina en -retry1).
// Cada traza se abre con: pnpm exec playwright show-trace <ruta del trace.zip>
//
// La llave y el cifrado son los de la Red (scripts/red-fotos.cjs): la variable RED_FOTOS_LLAVE o, si no está, el archivo
// de --llave o ~/.luma-llaves/red-fotos.key. Nunca se imprime.
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { abrirEn, leerLlave, paquetesEn, ErrorClaro } = require('./red-fotos.cjs');

const REPO = 'omarchii/luma-reservas';
const RAIZ = path.resolve(__dirname, '..');

/** Los archivos de una carpeta abierta: las trazas (trace.zip) y los pasos de cada intento (pasos/*.txt). */
function archivosEn(carpeta) {
  const todos = fs.readdirSync(carpeta, { withFileTypes: true, recursive: true }).filter((e) => e.isFile());
  const rutas = (filtro) => todos.filter(filtro).map((e) => path.join(e.parentPath ?? e.path, e.name)).sort();
  return {
    trazas: rutas((e) => /^trace(-\d+)?\.zip$/.test(e.name)),
    pasos: rutas((e) => path.basename(e.parentPath ?? e.path) === 'pasos' && e.name.endsWith('.txt')),
  };
}

function leerArgs(argv) {
  const o = { id: null, llave: null, archivo: null, destino: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--llave' || a === '--archivo' || a === '--destino') {
      if (!argv[i + 1]) throw new ErrorClaro(`Falta el valor de ${a}.`);
      o[a.slice(2)] = argv[++i];
    } else if (!a.startsWith('--') && !o.id) o.id = a;
    else throw new ErrorClaro(`No entiendo «${a}».`);
  }
  if (!o.id && !o.archivo) throw new ErrorClaro('Uso: pnpm trazas <id de corrida> [--llave <archivo>]  ·  pnpm trazas --archivo <ruta.enc>');
  if (o.id && !/^\d+$/.test(o.id)) throw new ErrorClaro(`El id de corrida es un número (el de la liga .../actions/runs/<id>): «${o.id}».`);
  return o;
}

function main() {
  const o = leerArgs(process.argv.slice(2));
  const llave = leerLlave(o.llave);
  const abiertos = [];
  if (o.archivo) {
    const base = path.resolve(o.destino ?? path.join(RAIZ, 'fidelidad', 'trazas-ci', 'local'));
    const destino = path.join(base, path.basename(o.archivo).replace(/\.enc$/, ''));
    abrirEn(o.archivo, llave, destino);
    abiertos.push({ artefacto: path.basename(destino), destino });
  } else {
    const base = path.resolve(o.destino ?? path.join(RAIZ, 'fidelidad', 'trazas-ci', o.id));
    const bajada = fs.mkdtempSync(path.join(os.tmpdir(), 'trazas-'));
    try {
      const r = spawnSync('gh', ['run', 'download', o.id, '-R', REPO, '-p', 'trazas-*', '-D', bajada], { stdio: ['ignore', 'inherit', 'pipe'] });
      if (r.error) throw new ErrorClaro(`No pude correr gh (${r.error.message}). Hace falta GitHub CLI con sesión iniciada.`);
      const paquetes = r.status === 0 ? paquetesEn(bajada) : [];
      if (!paquetes.length) {
        const detalle = String(r.stderr ?? '').trim();
        throw new ErrorClaro(
          `La corrida ${o.id} no tiene trazas que bajar${detalle ? ` (gh: ${detalle})` : ''}. Solo hay cuando una prueba de ` +
            'navegador falló o salió «flaky», el secreto RED_FOTOS_LLAVE existe y no han pasado 14 días.',
        );
      }
      for (const p of paquetes) {
        const destino = path.join(base, p.artefacto);
        abrirEn(p.archivo, llave, destino);
        abiertos.push({ artefacto: p.artefacto, destino });
      }
    } finally {
      fs.rmSync(bajada, { recursive: true, force: true });
    }
  }
  // Dentro del worktree, la ruta corta; fuera (--destino), la completa.
  const ruta = (p) => (path.relative(RAIZ, p).startsWith('..') ? p : path.relative(RAIZ, p));
  let hayTrazas = false;
  for (const a of abiertos) {
    const { trazas, pasos } = archivosEn(a.destino);
    hayTrazas ||= trazas.length > 0;
    console.log(`${a.artefacto}: ${pasos.length} ${pasos.length === 1 ? 'intento' : 'intentos'} con sus pasos y ${trazas.length} ${trazas.length === 1 ? 'traza' : 'trazas'}, en ${ruta(a.destino)}`);
    for (const p of pasos) console.log(`  pasos: ${ruta(p)}`);
    for (const t of trazas) console.log(`  traza: ${ruta(t)}`);
  }
  console.log('En los pasos, donde se quedó es el paso más adentro con ✘ (o «SIN TERMINAR»); junto a cada prueba va su error-context.md.');
  if (hayTrazas) console.log('Para abrir una traza: pnpm exec playwright show-trace <ruta del trace.zip>');
}

if (require.main === module) {
  try {
    main();
  } catch (e) {
    console.error(e instanceof ErrorClaro ? e.message : e);
    process.exit(1);
  }
}

module.exports = { archivosEn };
