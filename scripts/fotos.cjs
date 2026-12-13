/* eslint-disable @typescript-eslint/no-require-imports -- script de Node suelto, sin TypeScript */
// scripts/fotos.cjs: el corredor de capturas. Corre TODAS las capturas de una tanda (los zz-*.alumna.ts y zz-*.spec.ts
// provisionales que toman fotos para comparar con el dibujo) en UNA invocación: un servidor de pruebas y un navegador.
//
//   pnpm fotos <archivo o patrón>… [--puerto N] [--completo] [más opciones de Playwright]
//   pnpm fotos zz-fotos-k3.spec.ts zz-fidelidad-t5a.alumna.ts --puerto 3116
//   pnpm fotos "zz-*"                       # todos los zz de tests/e2e
//
// - Alumna y panel pueden ir mezclados: los dos lados comparten servidor y corren en sus proyectos de siempre
//   (alumna-telefono y alumna-computadora; computadora y telefono; tableta), con los mismos anchos que `pnpm test:e2e`.
// - Preparación mínima (playwright.fotos.config.ts): de las ~64 alumnas que entran en alumna-preparar, solo Sofía y las
//   sesiones que el archivo nombra (NUEVA_CEL, auth2d('…'), sesionYa(…)…). El proyecto preparar del panel va entero
//   (5 entradas: su «Entró por última vez» se ve en Usuarios). `--completo` hace entrar a todas, como siempre.
// - Antes borra las sesiones guardadas de corridas viejas (tests/e2e/.auth/*.json, que ya no valen con la base nueva):
//   un archivo que use una sesión que la preparación mínima no reconoce falla con «ENOENT … .auth/x.json» en vez de
//   sacar fotos sin sesión. Entonces, `--completo`.
// - Puerto: --puerto, o E2E_PORT, o 3100. Pide 6 GB libres al lanzar (regla de la máquina) y no deja procesos: Playwright
//   cierra el servidor y el navegador al terminar, también con Ctrl+C; con SIGTERM, SIGHUP o SIGBREAK se le pasa la señal
//   (en Windows se mata su árbol con taskkill).
// - Candado del navegador del worktree, el mismo que usan las sesiones: luma\.worktrees\<carpeta del worktree>-navegador.lock
//   (o la ruta de NAVEGADOR_LOCK, si el worktree usa otro nombre, como 4c-navegador.lock). Si existe y su dueño sigue vivo,
//   o no se puede saber (una carpeta hecha con mkdir, o un archivo sin pid), sale con código 4 sin tocar nada. Si no
//   existe, lo toma y lo suelta al salir.
// - Antes de correrlo: `pnpm exec tsc --noEmit` y `pnpm lint` en verde (un archivo que no compila gasta el arranque).
// - Se corre con el pnpm de siempre en el PATH (el servidor arranca con `pnpm e2e:server`):
//   npx -y -p node@22.23.4 -p pnpm@11.1.1 -- pnpm fotos <archivos>
const { existsSync, readdirSync, rmSync, writeFileSync, readFileSync, mkdirSync, renameSync } = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');

const raiz = path.resolve(__dirname, '..');
const DIR_PRUEBAS = path.join(raiz, 'tests', 'e2e');
const AUTH = path.join(DIR_PRUEBAS, '.auth');
const MEMORIA_GB = 6;

const salir = (mensaje, codigo = 2) => {
  console.error(mensaje);
  process.exit(codigo);
};

// Argumentos: archivos o patrones, --puerto N, --completo; lo demás (que empiece con -) va tal cual a Playwright.
const args = process.argv.slice(2);
let puerto = process.env.E2E_PORT ?? '3100';
let completo = false;
const patrones = [];
const extra = [];
// Opciones de Playwright que llevan valor aparte (-g «texto»): el valor no es un archivo. Ojo: -g filtra solo los zz, no la preparación.
const CON_VALOR = new Set(['-g', '--grep', '--grep-invert', '--project', '--reporter', '--retries', '--timeout', '--repeat-each', '--output', '--max-failures', '-j', '--workers']);
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--puerto') puerto = args[++i];
  else if (a.startsWith('--puerto=')) puerto = a.slice('--puerto='.length);
  else if (a === '--completo') completo = true;
  else if (CON_VALOR.has(a) && args[i + 1] !== undefined) extra.push(a, args[++i]);
  else if (a.startsWith('-')) extra.push(a);
  else patrones.push(a);
}
if (!/^\d+$/.test(puerto ?? '')) salir(`Puerto no válido: ${puerto}`);
if (!patrones.length) salir('Uso: pnpm fotos <archivo o patrón>… [--puerto N] [--completo]\n(Sin archivos no corre: la batería entera no es para fotos.)');

// Un patrón con * o ? se busca entre los nombres de tests/e2e; si no, es un archivo (ruta o nombre dentro de tests/e2e).
const PRUEBA = /\.(alumna|spec|tableta|flujo)\.ts$/;
const nombres = readdirSync(DIR_PRUEBAS).filter((n) => PRUEBA.test(n) && !/\.setup\.ts$/.test(n));
const comoRegex = (p) => new RegExp(`^${p.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.')}$`);
const archivos = new Set();
for (const p of patrones) {
  if (/[*?]/.test(p)) {
    const re = comoRegex(path.basename(p));
    const hallados = nombres.filter((n) => re.test(n));
    if (!hallados.length) salir(`Ningún archivo de tests/e2e coincide con «${p}».`);
    hallados.forEach((n) => archivos.add(n));
    continue;
  }
  const ruta = [path.resolve(p), path.join(DIR_PRUEBAS, p)].find((r) => existsSync(r));
  if (!ruta) salir(`No existe: ${p}`);
  if (path.dirname(ruta) !== DIR_PRUEBAS) salir(`Solo archivos de tests/e2e: ${p}`);
  const n = path.basename(ruta);
  if (!PRUEBA.test(n) || /\.setup\.ts$/.test(n)) salir(`No es un archivo de pruebas de navegador: ${p}`);
  archivos.add(n);
}
const lista = [...archivos].sort().map((n) => `tests/e2e/${n}`);

// --- Candados: se crean de forma atómica (flag 'wx'). Uno que ya existe es de otro mientras alguno de sus pids viva.
/** ¿Sigue vivo el proceso? EPERM: existe, aunque no sea nuestro. */
const vivo = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === 'EPERM';
  }
};
/** Los pids que guarda un candado («… pid 123 hijo 456»), o null si no se puede saber de quién es (carpeta, sin pid). */
const pidsDe = (texto) => {
  const m = /\bpid (\d+)(?: hijo (\d+))?/.exec(texto ?? '');
  return m ? [m[1], m[2]].filter(Boolean).map(Number) : null;
};
const leer = (ruta) => {
  try {
    return readFileSync(ruta, 'utf8');
  } catch {
    return null; // una carpeta (mkdir de las sesiones), o se acaba de ir
  }
};
const tomados = new Map(); // ruta -> texto base (sin pids)
const contenido = (base, hijoPid) => `${base}, pid ${process.pid}${hijoPid ? ` hijo ${hijoPid}` : ''}\n`;
/** Toma el candado o sale con código 4 sin tocar nada. Uno viejo (todos sus pids muertos) se quita y se toma. */
function tomar(ruta, base, deQuien) {
  for (let intento = 0; intento < 2; intento++) {
    try {
      writeFileSync(ruta, contenido(base), { flag: 'wx' });
      tomados.set(ruta, base);
      return;
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
    }
    const texto = leer(ruta);
    const pids = pidsDe(texto);
    if (!pids) salir(`${deQuien} está tomado (${ruta}) y no se sabe por quién: espera a que lo suelten o, si no hay nadie, bórralo.`, 4);
    const vivos = pids.filter(vivo);
    if (vivos.length) salir(`${deQuien} está tomado (${ruta}, pid ${vivos.join(' y ')} vivo): espera y sigue con otra tarea.`, 4);
    // Viejo: se aparta con otro nombre y solo se borra si es el mismo que se leyó (otro pudo tomarlo en medio).
    const aparte = `${ruta}.viejo-${process.pid}`;
    try {
      renameSync(ruta, aparte);
    } catch {
      continue;
    }
    if (leer(aparte) === texto) rmSync(aparte, { force: true });
    else {
      try {
        renameSync(aparte, ruta);
      } catch {}
      salir(`${deQuien} cambió de dueño mientras se revisaba (${ruta}): vuelve a intentar.`, 4);
    }
  }
  salir(`No pude tomar ${ruta}: vuelve a intentar.`, 4);
}
/** Anota el pid del hijo en los candados propios (cuenta como vivo si cualquiera de los dos vive). */
const anotarHijo = (hijoPid) => {
  for (const [ruta, base] of tomados) {
    try {
      writeFileSync(ruta, contenido(base, hijoPid));
    } catch {}
  }
};
/** Suelta solo los candados propios. También corre al salir por process.exit. */
const soltar = () => {
  for (const ruta of tomados.keys()) {
    const pids = pidsDe(leer(ruta));
    if (pids && pids[0] === process.pid) rmSync(ruta, { force: true });
  }
  tomados.clear();
};
process.on('exit', soltar);

// El del navegador del worktree, el que usan las sesiones (CLAUDE.md, «Memoria y repeticiones»): .worktrees\<carpeta>-navegador.lock.
// Fuera de una carpeta .worktrees (otra computadora, la CI) no hay candado de sesiones: queda solo el de este worktree.
const carpeta = path.basename(raiz);
const enWorktrees = path.basename(path.dirname(raiz)) === '.worktrees';
const candadoNavegador = process.env.NAVEGADOR_LOCK || (enWorktrees ? path.join(path.dirname(raiz), `${carpeta}-navegador.lock`) : null);
// Hora local, como la escriben las sesiones («r-pal-2 capturas alumnas, puerto 3126, 2026-12-12T17:55:38»).
const hora = new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 19);
const base = `${carpeta} pnpm fotos, puerto ${puerto}, ${hora}`;
if (candadoNavegador) tomar(candadoNavegador, base, 'El navegador de este worktree');
// Un corredor a la vez en este worktree (comparten la base .pglite-e2e).
mkdirSync(AUTH, { recursive: true });
tomar(path.join(AUTH, 'fotos.lock'), base, 'El corredor de fotos de este worktree');

// Memoria: cada corrida con navegador y servidor pide 6 GB libres al lanzarse. Sin ellos se espera, no se insiste.
const libresGB = os.freemem() / 1024 ** 3;
if (libresGB < MEMORIA_GB) salir(`Hay ${libresGB.toFixed(1)} GB libres y hacen falta ${MEMORIA_GB}: espera y sigue con otra tarea.`, 3);

// Las sesiones de corridas viejas ya no valen (la base se vuelve a crear al arrancar): fuera, para que una que falte se note.
for (const n of readdirSync(AUTH)) if (n.endsWith('.json') && n !== 'espera.json') rmSync(path.join(AUTH, n), { force: true });

console.log(`› ${lista.length} archivo(s), puerto ${puerto}, ${libresGB.toFixed(1)} GB libres: ${lista.join(', ')}`);
const inicio = Date.now();
const hijo = spawn(
  process.execPath,
  [path.join(raiz, 'node_modules', '@playwright', 'test', 'cli.js'), 'test', '-c', 'playwright.fotos.config.ts', ...extra, ...lista],
  {
    cwd: raiz,
    stdio: 'inherit',
    env: {
      ...process.env,
      E2E_PORT: puerto,
      FOTOS_ARCHIVOS: JSON.stringify(lista),
      FOTOS_COMPLETO: completo ? '1' : '',
      FOTOS_DECIR_SESIONES: '1',
    },
  },
);
hijo.on('error', (e) => {
  soltar();
  salir(`No pude arrancar Playwright: ${e.message}`, 1);
});
if (hijo.pid) anotarHijo(hijo.pid);

// Ctrl+C llega también a Playwright (mismo grupo de la consola), que cierra el servidor y el navegador; aquí solo se espera.
process.on('SIGINT', () => {});
// Las demás señales no le llegan solas: se le pasan. En Windows no hay señales entre procesos: se mata su árbol (servidor
// y navegador incluidos) con taskkill. Si en 20 s no sale, se suelta el candado y se sale igual.
const matarHijo = (senal) => {
  if (!hijo.pid || hijo.exitCode !== null || hijo.signalCode !== null) return;
  if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(hijo.pid), '/T', '/F'], { stdio: 'ignore' });
  else {
    try {
      hijo.kill(senal);
    } catch {}
  }
};
for (const senal of ['SIGTERM', 'SIGHUP', 'SIGBREAK'].filter((s) => s in os.constants.signals)) {
  process.on(senal, () => {
    console.error(`› ${senal}: cerrando Playwright…`);
    matarHijo(senal);
    setTimeout(() => {
      matarHijo('SIGKILL');
      soltar();
      process.exit(1);
    }, 20_000).unref();
  });
}
hijo.on('exit', (codigo, senal) => {
  soltar();
  const s = Math.round((Date.now() - inicio) / 1000);
  console.log(`› Corredor de fotos: ${Math.floor(s / 60)} min ${s % 60} s${codigo !== 0 ? ` (salió con ${codigo ?? senal})` : ''}.`);
  process.exit(codigo ?? 1);
});
