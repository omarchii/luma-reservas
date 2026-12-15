/* eslint-disable @typescript-eslint/no-require-imports -- script de Node suelto, sin TypeScript */
// Baja y descifra las fotos que la Red de GitHub (.github/workflows/red.yml) subió cifradas: las de los grupos donde
// alguna foto cambió, falta o sobra (o las de muestra de una corrida a mano).
//
// Uso: pnpm red:fotos <id de corrida> [--llave <archivo>] [--destino <carpeta>]
//      pnpm red:fotos --archivo <ruta.enc> [--llave <archivo>] [--destino <carpeta>]   (un paquete local, sin gh)
//
// Con <id> baja los artefactos red-fotos-* de esa corrida con gh (gh run download) y deja cada uno en
// fidelidad/red-ci/<id>/<artefacto>/: resumen.txt, antes/, nuevo/ y diferencias/. Con --archivo, en
// fidelidad/red-ci/local/<nombre del archivo>/.
//
// La llave: la variable RED_FOTOS_LLAVE o, si no está, el archivo de --llave o ~/.luma-llaves/red-fotos.key (en esta
// computadora, C:\Users\OMARCHI\.luma-llaves\red-fotos.key). Es la misma del secreto RED_FOTOS_LLAVE del repo.
//
// El paquete es el de scripts/red-empacar.sh: un tar.gz cifrado con openssl enc -aes-256-cbc -pbkdf2 -iter 200000
// -md sha256 -salt, es decir, «Salted__» + 8 bytes de sal y luego los datos; de la llave y la sal salen 48 bytes con
// PBKDF2-SHA256 (200000 vueltas): 32 de llave AES y 16 de IV. Aquí se descifra con node:crypto y se desempaca con el tar
// del sistema (Windows 10+ y Git Bash lo traen).
const { spawnSync } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');

const REPO = 'omarchii/luma-reservas';
const VUELTAS = 200000;
const RAIZ = path.resolve(__dirname, '..');

class ErrorClaro extends Error {}

/** Descifra un paquete de openssl enc (AES-256-CBC, PBKDF2-SHA256, con sal). Con la llave equivocada, ErrorClaro. */
function descifrar(datos, llave) {
  const cabeza = Buffer.from('Salted__');
  if (datos.length < 32 || !datos.subarray(0, 8).equals(cabeza)) {
    throw new ErrorClaro('El archivo no es un paquete cifrado de la red (no empieza con «Salted__»).');
  }
  const sal = datos.subarray(8, 16);
  const derivado = crypto.pbkdf2Sync(Buffer.from(llave, 'utf8'), sal, VUELTAS, 48, 'sha256');
  const descifrador = crypto.createDecipheriv('aes-256-cbc', derivado.subarray(0, 32), derivado.subarray(32, 48));
  let claro;
  try {
    claro = Buffer.concat([descifrador.update(datos.subarray(16)), descifrador.final()]);
  } catch {
    throw new ErrorClaro('No se pudo descifrar: la llave no es la de este paquete.');
  }
  // El relleno puede salir bien por casualidad con otra llave (1 de cada ~256): lo de dentro debe ser un gzip sano.
  if (claro[0] !== 0x1f || claro[1] !== 0x8b) throw new ErrorClaro('No se pudo descifrar: la llave no es la de este paquete.');
  return claro;
}

/** El tar (sin comprimir) de un paquete: descifra y descomprime. */
function abrir(datos, llave) {
  const gz = descifrar(datos, llave);
  try {
    return zlib.gunzipSync(gz);
  } catch {
    throw new ErrorClaro('No se pudo descifrar: la llave no es la de este paquete.');
  }
}

function tar(args, entrada, cwd) {
  const r = spawnSync('tar', args, { input: entrada, cwd, maxBuffer: 64 * 1024 * 1024 });
  if (r.error) throw new ErrorClaro(`No pude correr tar (${r.error.message}). Hace falta el tar del sistema.`);
  if (r.status !== 0) throw new ErrorClaro(`tar ${args[0]} falló: ${String(r.stderr).trim()}`);
  return String(r.stdout);
}

/**
 * Desempaca el tar en `destino` (que no debe existir). Rechaza rutas absolutas o con «..», y toda entrada que no sea
 * archivo normal o carpeta (enlaces simbólicos o duros, dispositivos…): un enlace podría apuntar fuera de `destino`.
 */
function desempacar(tarClaro, destino) {
  const miembros = tar(['tf', '-'], tarClaro).split(/\r?\n/).filter(Boolean);
  const mala = miembros.find((m) => path.isAbsolute(m) || /^[a-zA-Z]:/.test(m) || m.split(/[\\/]/).includes('..'));
  if (mala) throw new ErrorClaro(`El paquete trae una ruta que no se acepta: ${mala}`);
  // El listado largo empieza cada renglón con el tipo, como ls -l, en el tar de GNU (Git Bash) y en el de Windows
  // (bsdtar): «-» archivo, «d» carpeta, «l» enlace simbólico, «h» enlace duro… Solo pasan «-» y «d».
  const largo = tar(['tvf', '-'], tarClaro).split(/\r?\n/).filter(Boolean);
  const rara = largo.find((r) => r[0] !== '-' && r[0] !== 'd');
  if (rara) throw new ErrorClaro(`El paquete trae una entrada que no es archivo ni carpeta: ${rara}`);
  if (largo.length !== miembros.length) throw new ErrorClaro('El paquete no se pudo revisar: su listado no cuadra.');
  fs.mkdirSync(destino, { recursive: true });
  tar(['xf', '-'], tarClaro, destino);
}

function contarFotos(carpeta) {
  let n = 0;
  for (const e of fs.readdirSync(carpeta, { withFileTypes: true, recursive: true })) {
    if (e.isFile() && e.name.endsWith('.png')) n++;
  }
  return n;
}

function leerLlave(archivo) {
  const env = process.env.RED_FOTOS_LLAVE;
  if (env) return env.replace(/[\r\n]+$/, '');
  const ruta = archivo ?? path.join(os.homedir(), '.luma-llaves', 'red-fotos.key');
  if (!fs.existsSync(ruta)) {
    throw new ErrorClaro(`No encuentro la llave: ni la variable RED_FOTOS_LLAVE ni el archivo ${ruta}.`);
  }
  const llave = fs.readFileSync(ruta, 'utf8').replace(/[\r\n]+$/, '');
  if (!llave) throw new ErrorClaro(`El archivo de la llave está vacío: ${ruta}`);
  return llave;
}

/** Descifra `archivo` y lo deja en `destino`; si algo falla, no queda nada a medias. Devuelve cuántas fotos trae. */
function abrirEn(archivo, llave, destino) {
  const tarClaro = abrir(fs.readFileSync(archivo), llave);
  const parcial = `${destino}.parcial-${process.pid}`;
  fs.rmSync(parcial, { recursive: true, force: true });
  try {
    desempacar(tarClaro, parcial);
    fs.rmSync(destino, { recursive: true, force: true });
    fs.renameSync(parcial, destino);
  } catch (e) {
    fs.rmSync(parcial, { recursive: true, force: true });
    throw e;
  }
  return contarFotos(destino);
}

/** Los .enc de una carpeta bajada con gh: `{ artefacto, archivo }` (gh deja cada artefacto en su carpeta). */
function paquetesEn(carpeta) {
  return fs
    .readdirSync(carpeta, { withFileTypes: true, recursive: true })
    .filter((e) => e.isFile() && e.name.endsWith('.enc'))
    .map((e) => {
      const dir = e.parentPath ?? e.path;
      const artefacto = path.resolve(dir) === path.resolve(carpeta) ? path.basename(e.name, '.enc') : path.basename(dir);
      return { artefacto, archivo: path.join(dir, e.name) };
    })
    .sort((a, b) => a.artefacto.localeCompare(b.artefacto));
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
  if (!o.id && !o.archivo) throw new ErrorClaro('Uso: pnpm red:fotos <id de corrida> [--llave <archivo>]  ·  pnpm red:fotos --archivo <ruta.enc>');
  if (o.id && !/^\d+$/.test(o.id)) throw new ErrorClaro(`El id de corrida es un número (el de la liga .../actions/runs/<id>): «${o.id}».`);
  return o;
}

function main() {
  const o = leerArgs(process.argv.slice(2));
  const llave = leerLlave(o.llave);
  const resultados = [];
  let base;
  if (o.archivo) {
    base = path.resolve(o.destino ?? path.join(RAIZ, 'fidelidad', 'red-ci', 'local'));
    const nombre = path.basename(o.archivo).replace(/\.enc$/, '').replace(/\.tar\.gz$/, '');
    const destino = path.join(base, nombre);
    resultados.push({ artefacto: nombre, fotos: abrirEn(o.archivo, llave, destino), destino });
  } else {
    base = path.resolve(o.destino ?? path.join(RAIZ, 'fidelidad', 'red-ci', o.id));
    const bajada = fs.mkdtempSync(path.join(os.tmpdir(), 'red-fotos-'));
    try {
      const r = spawnSync('gh', ['run', 'download', o.id, '-R', REPO, '-p', 'red-fotos-*', '-D', bajada], { stdio: ['ignore', 'inherit', 'pipe'] });
      if (r.error) throw new ErrorClaro(`No pude correr gh (${r.error.message}). Hace falta GitHub CLI con sesión iniciada.`);
      const paquetes = r.status === 0 ? paquetesEn(bajada) : [];
      if (!paquetes.length) {
        const detalle = String(r.stderr ?? '').trim();
        throw new ErrorClaro(
          `La corrida ${o.id} no tiene fotos que bajar${detalle ? ` (gh: ${detalle})` : ''}. Solo hay cuando alguna foto cambió ` +
            '(o con muestra en una corrida a mano), el secreto RED_FOTOS_LLAVE existe y no han pasado 14 días.',
        );
      }
      for (const p of paquetes) {
        const destino = path.join(base, p.artefacto);
        resultados.push({ artefacto: p.artefacto, fotos: abrirEn(p.archivo, llave, destino), destino });
      }
    } finally {
      fs.rmSync(bajada, { recursive: true, force: true });
    }
  }
  for (const r of resultados) console.log(`${r.artefacto}: ${r.fotos} fotos`);
  const total = resultados.reduce((s, r) => s + r.fotos, 0);
  console.log(`${total} fotos en ${resultados.length === 1 ? resultados[0].destino : base}`);
}

if (require.main === module) {
  try {
    main();
  } catch (e) {
    // Sin basura: la carpeta de la corrida, si quedó vacía, se va.
    for (const d of [path.join(RAIZ, 'fidelidad', 'red-ci')].flatMap((c) => (fs.existsSync(c) ? fs.readdirSync(c).map((n) => path.join(c, n)) : []))) {
      if (fs.statSync(d).isDirectory() && !fs.readdirSync(d).length) fs.rmdirSync(d);
    }
    console.error(e instanceof ErrorClaro ? e.message : e);
    process.exit(1);
  }
}

module.exports = { descifrar, abrir, abrirEn, leerLlave, paquetesEn, ErrorClaro, VUELTAS };
