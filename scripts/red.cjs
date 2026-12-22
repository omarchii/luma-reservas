/* eslint-disable @typescript-eslint/no-require-imports -- script de Node suelto, sin TypeScript */
// La red de la base compartida: pnpm red panel|alumna [--base [--forzar]] [--solo <patrón>] [--grupo <N> [--ancho <A>]] | --aceptar | --repartir.
// Corre las capturas en el contenedor de test:e2e:hora a la hora fija RED_HORA y las compara con fidelidad/base (con
// --base, las guarda como base). Cada lado se parte en grupos fijos (scripts/red-filas.cjs, por tiempo medido); cada
// grupo corre en su contenedor, con su servidor y su base, todos a la misma hora. RED_FILAS (3 por omisión) dice
// cuántos corren a la vez: con menos, los demás esperan turno y las fotos salen iguales. RED_GRUPOS cambia el reparto
// (solo para medir: una base sacada con otro reparto no sirve para comparar). RED_MEMORIA es el tope de cada contenedor (6g).
// --solo <patrón>: solo las pruebas que coinciden (grep de Playwright), solo en sus grupos, y compara solo sus capturas.
// --grupo <N> (o fN): solo ese grupo del reparto, entero; como cada grupo arranca con base nueva, sus fotos salen igual
// que en la red completa. Compara solo sus capturas con las de la base; sin base, solo las deja en
// test-results-hora/fidelidad-<lado> (así lo usa la CI, .github/workflows/red.yml). Sale con 3 si el reparto no tiene ese grupo.
// --ancho telefono|computadora: con --grupo y solo en la alumna, corre ese ancho del grupo (la preparación y ese proyecto).
// RED_REPARTO=ci: el reparto de la CI (`gruposCI` de red-filas.cjs: más máquinas, alguna por ancho) en vez del de siempre;
// RED_GRUPOS no cuenta entonces. Sin RED_REPARTO, el reparto de la computadora es el de siempre.
// --aceptar: pasa a base lo que sacó la última corrida, sin volver a correr (con el OK del usuario).
// --repartir: con los tiempos de la última corrida completa, sugiere minutos y repartos; no cambia nada.
// Una base que ya existe no se rehace sin --forzar. Junto a la base queda COMMIT.txt (de qué commit salió, si había
// cambios sin commit y con qué reparto), y cada comparación lo dice. Siempre se compara en estricto, punto por punto.
const { execFileSync, spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');
const { LADOS, DE_CAPTURAS, repartir, gruposDe, envDeGrupo, argumentosDeGrupo, grupoResto, sugerirMinutos } = require('./red-filas.cjs');

const RED_HORA = process.env.RED_HORA ?? '2026-12-09 11:00';
const USO = 'Uso: pnpm red panel|alumna [--base [--forzar]] [--solo <patrón>] [--grupo <N> [--ancho telefono|computadora]] | --aceptar | --repartir';
const salirCon = (mensaje, codigo = 2) => {
  console.error(mensaje);
  process.exit(codigo);
};

// --- Argumentos ---
const [cual, ...resto] = process.argv.slice(2);
const op = { base: false, forzar: false, solo: null, grupo: null, ancho: null, aceptar: false, repartir: false };
for (let i = 0; i < resto.length; i++) {
  const b = resto[i];
  if (b === '--base') op.base = true;
  else if (b === '--forzar') op.forzar = true;
  else if (b === '--aceptar') op.aceptar = true;
  else if (b === '--repartir') op.repartir = true;
  else if (b === '--solo' && resto[i + 1] !== undefined && !resto[i + 1].startsWith('--')) op.solo = resto[++i];
  else if (b === '--grupo' && /^f?[1-9]\d*$/.test(resto[i + 1] ?? '')) op.grupo = `f${resto[++i].replace(/^f/, '')}`;
  else if (b === '--ancho' && ['telefono', 'computadora'].includes(resto[i + 1])) op.ancho = resto[++i];
  else salirCon(USO);
}
const sueltas = [op.aceptar, op.repartir].filter(Boolean).length;
if (
  !Object.hasOwn(LADOS, cual ?? '') ||
  (op.forzar && !op.base) ||
  ((op.solo !== null || op.grupo !== null) && op.base) ||
  (sueltas > 0 && (op.base || op.solo !== null || op.grupo !== null)) ||
  sueltas > 1 ||
  // --ancho: solo la alumna, solo con --grupo y sin --solo (ni --base, --aceptar o --repartir, ya cubiertos arriba).
  (op.ancho !== null && (op.grupo === null || op.solo !== null || !LADOS[cual].anchos))
) {
  salirCon(USO);
}

const raiz = path.resolve(__dirname, '..');
const carpeta = path.basename(raiz).toLowerCase().replace(/[^a-z0-9_.-]/g, '-');
const base = path.join(raiz, 'fidelidad', 'base', cual);
const despues = path.join(raiz, 'fidelidad', 'despues', cual);
const resultados = path.join(raiz, 'test-results-hora');
// Lo de cada lado va aparte: correr un lado no borra lo que se puede aceptar del otro (test:e2e:hora a mano sí lo borra todo).
const juntas = path.join(resultados, `fidelidad-${cual}`);
const ultima = path.join(resultados, `ULTIMA-${cual}.json`);
const tiempos = path.join(raiz, 'fidelidad', 'tiempos', `TIEMPOS-${cual}.json`);
const git = (...args) => execFileSync('git', ['-C', raiz, ...args], { encoding: 'utf8' }).trim();

/** Los .png de `dir` y sus subcarpetas, con su ruta desde `dir` y barras normales. */
function pngs(dir, sub = '') {
  const aqui = path.join(dir, sub);
  if (!fs.existsSync(aqui)) return [];
  return fs.readdirSync(aqui, { withFileTypes: true }).flatMap((e) => {
    const rel = sub ? `${sub}/${e.name}` : e.name;
    if (e.isDirectory()) return pngs(dir, rel);
    return e.name.endsWith('.png') ? [rel] : [];
  });
}
const copiar = (de, a) => {
  fs.mkdirSync(path.dirname(a), { recursive: true });
  fs.copyFileSync(de, a);
};
const lineaReparto = (commitTxt) => commitTxt.split('\n').find((r) => r.startsWith('reparto:')) ?? '';

// --- --repartir ---
if (op.repartir) {
  if (!fs.existsSync(tiempos)) salirCon(`No hay tiempos de ${cual}: corre antes una red completa (pnpm red ${cual}).`);
  const minutos = sugerirMinutos(cual, JSON.parse(fs.readFileSync(tiempos, 'utf8')));
  console.log(`Minutos medidos en la última red completa de ${cual}:`);
  for (const [archivo, m] of Object.entries(minutos)) console.log(`  ${archivo}: ${m}`);
  const piezas = Object.entries(minutos).map(([nombre, m]) => ({ nombre, minutos: m }));
  for (let n = 1; n <= Math.min(4, piezas.length); n++) {
    const grupos = repartir(piezas, n);
    const largo = Math.max(...grupos.map((g) => g.reduce((s, a) => s + minutos[a], 0)));
    console.log(`\n${n} grupo(s), el más largo de ${largo.toFixed(1)} min:`);
    grupos.forEach((g, i) => console.log(`  f${i + 1}: ${g.join(', ')}`));
  }
  console.log('\nPara usarlos, cambia los minutos en scripts/red-filas.cjs (con commit): pide base nueva.');
  process.exit(0);
}

// --- --aceptar ---
if (op.aceptar) {
  if (!fs.existsSync(ultima)) salirCon(`No hay una corrida de ${cual} que aceptar (falta ${path.relative(raiz, ultima)}).`);
  const u = JSON.parse(fs.readFileSync(ultima, 'utf8'));
  const commitBase = path.join(base, 'COMMIT.txt');
  if (u.modo !== 'completa' && fs.existsSync(commitBase) && lineaReparto(fs.readFileSync(commitBase, 'utf8')) !== `reparto: ${u.reparto}`) {
    console.warn(`Ojo: la base salió con otro reparto (${lineaReparto(fs.readFileSync(commitBase, 'utf8')) || 'en fila, sin grupos'}) que esta corrida (${u.reparto}).`);
  }
  if (!u.pruebasOk) salirCon(`La última corrida de ${cual} tuvo pruebas falladas: no se acepta. Corre la red otra vez.`);
  const faltan = u.capturas.filter((rel) => !fs.existsSync(path.join(juntas, rel)));
  if (!u.capturas.length || faltan.length) salirCon(`Faltan capturas de la última corrida en ${path.relative(raiz, juntas)}: no se acepta.`);
  const origen = `${u.commit}\n${u.sucio ? 'con cambios sin commit' : 'sin cambios sin commit'}\nreparto: ${u.reparto}\n`;
  if (u.modo === 'completa') {
    fs.rmSync(base, { recursive: true, force: true });
    fs.cpSync(juntas, base, { recursive: true });
    fs.writeFileSync(path.join(base, 'COMMIT.txt'), origen);
  } else {
    if (!fs.existsSync(base)) salirCon(`No hay base en fidelidad/base/${cual}: una corrida --solo o --grupo no basta para sacarla.`);
    for (const rel of u.capturas) copiar(path.join(juntas, rel), path.join(base, rel));
    const commitTxt = path.join(base, 'COMMIT.txt');
    const antes = fs.existsSync(commitTxt) ? fs.readFileSync(commitTxt, 'utf8') : '';
    fs.writeFileSync(
      commitTxt,
      `${antes}aceptadas con ${[u.patron !== null ? `--solo «${u.patron}»` : '', u.grupo ? `--grupo ${u.grupo}` : '', u.ancho ? `--ancho ${u.ancho}` : ''].filter(Boolean).join(' ')} de ${u.commit} (${u.sucio ? 'con' : 'sin'} cambios sin commit), ${u.fecha}: ${u.capturas.length} capturas\n`,
    );
  }
  console.log(`Pasaron a fidelidad/base/${cual} ${u.capturas.length} capturas (corrida ${u.modo}${u.patron ? ` «${u.patron}»` : ''}${u.grupo ? ` ${u.grupo}` : ''}${u.ancho ? ` ${u.ancho}` : ''}, ${u.fecha}).`);
  console.log(`COMMIT.txt:\n${fs.readFileSync(path.join(base, 'COMMIT.txt'), 'utf8').trim()}`);
  process.exit(0);
}

// --- Una corrida ---
if (op.base && fs.existsSync(base) && !op.forzar) salirCon(`Ya hay una base en fidelidad/base/${cual}. Para rehacerla: pnpm red ${cual} --base --forzar`);
if (!op.base && op.grupo === null && !fs.existsSync(base)) salirCon(`No hay base en fidelidad/base/${cual}. Sácala primero: pnpm red ${cual} --base`);

// De qué commit sale la corrida: se lee antes de correr, por si alguien hace commit o edita mientras tanto.
const commit = git('rev-parse', 'HEAD');
const sucio = git('status', '--porcelain') !== '';

// El reparto: fijo por el archivo de filas; lo que no esté en la lista va a un grupo «resto», al final.
const lado = LADOS[cual];
if (process.env.RED_REPARTO !== undefined && process.env.RED_REPARTO !== 'ci') salirCon(`RED_REPARTO no válido: «${process.env.RED_REPARTO}» (solo «ci»).`);
const ci = process.env.RED_REPARTO === 'ci';
const n = Number(process.env.RED_GRUPOS ?? lado.grupos);
if (!ci && (!Number.isInteger(n) || n < 1)) salirCon(`RED_GRUPOS no válido: «${process.env.RED_GRUPOS}».`);
const info = gruposDe(cual, { ci, n }); // { archivos, ancho }: el ancho solo lo trae un grupo de la CI partido por ancho
const sobrantes = grupoResto(cual, fs.readdirSync(path.join(raiz, 'tests', 'e2e')), ci);
if (sobrantes.length) {
  console.warn(`Ojo: ${sobrantes.join(', ')} no está en scripts/red-filas.cjs; corre en un grupo «resto». Dale sus minutos (pnpm red ${cual} --repartir).`);
  info.push({ archivos: sobrantes, ancho: '' });
}
const grupos = info.map((g) => g.archivos);
const reparto = `${ci ? 'de la CI, ' : ''}${grupos.length} grupo(s): ${info.map((g) => g.archivos.join('+') + (g.ancho ? ` (${g.ancho})` : '')).join(' | ')}`;

// Con --solo: qué archivos de capturas tienen esas pruebas (se pregunta a Playwright en esta máquina, sin servidor).
let aCorrer = grupos.map((archivos, i) => ({ nombre: `f${i + 1}`, archivos }));
if (op.solo !== null) {
  const lista = spawnSync(
    process.execPath,
    [path.join(raiz, 'node_modules', '@playwright', 'test', 'cli.js'), 'test', '--list', '--reporter=json', '--grep', op.solo, ...argumentosDeGrupo(cual, grupos.flat())],
    { cwd: raiz, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, env: { ...process.env, CAPTURAS: '1', TRES_PUNTOS: '1', PLAYWRIGHT_JSON_OUTPUT_FILE: '' } },
  );
  let informe;
  try {
    informe = JSON.parse(lista.stdout);
  } catch {
    salirCon(`No pude listar las pruebas de «${op.solo}»:\n${lista.stderr || lista.stdout}`, 1);
  }
  if (informe.errors?.length) salirCon(`Playwright no pudo listar las pruebas:\n${informe.errors.map((e) => e.message ?? JSON.stringify(e)).join('\n')}`, 1);
  const conPruebas = new Set();
  const recorrer = (suite) => {
    if ((suite.specs ?? []).length) conPruebas.add(path.basename(suite.file ?? ''));
    (suite.suites ?? []).forEach(recorrer);
  };
  (informe.suites ?? []).forEach(recorrer);
  const archivos = [...conPruebas].filter((a) => DE_CAPTURAS[cual].test(a));
  aCorrer = aCorrer.filter((g) => g.archivos.some((a) => archivos.includes(a)));
  if (!aCorrer.length) salirCon(`Ninguna prueba de capturas de ${cual} coincide con «${op.solo}».`);
  console.log(`› --solo «${op.solo}»: ${archivos.join(', ')} (${aCorrer.map((g) => g.nombre).join(', ')})`);
}
if (op.grupo !== null) {
  if (!grupos[Number(op.grupo.slice(1)) - 1]) salirCon(`El reparto de ${cual} no tiene ${op.grupo}: ${reparto}.`, 3);
  const suyo = info[Number(op.grupo.slice(1)) - 1].ancho;
  // Un grupo de la CI partido por ancho no se corre en el otro (ni en los dos): el trabajo de la CI y este deben coincidir.
  if (suyo && op.ancho !== suyo) salirCon(`En el reparto de la CI, ${op.grupo} es solo del ancho ${suyo}: agrega --ancho ${suyo}.`);
  aCorrer = aCorrer.filter((g) => g.nombre === op.grupo);
  // La CI corre el commit de antes con las herramientas del nuevo: si ahí el archivo del grupo todavía no existe, es lo
  // mismo que no tener el grupo (3: todas sus fotos son nuevas), no una falla.
  if (aCorrer.length && !aCorrer[0].archivos.some((a) => fs.existsSync(path.join(raiz, 'tests', 'e2e', a)))) {
    salirCon(`Este commit no tiene ${aCorrer[0].archivos.join(', ')}: no hay nada que correr en ${op.grupo}.`, 3);
  }
  if (!aCorrer.length) salirCon(`Ninguna prueba de «${op.solo}» está en ${op.grupo}.`);
  console.log(`› --grupo ${op.grupo}${op.ancho ? ` --ancho ${op.ancho}` : ''}: ${aCorrer[0].archivos.join(', ')}`);
}
const parcial = op.solo !== null || op.grupo !== null;

// --- Docker: que responda, que nadie de esta carpeta esté corriendo, la imagen, y cuántos caben a la vez ---
const docker = (args, opciones = {}) => spawnSync('docker', args, { stdio: 'inherit', ...opciones });
const texto = (args) => spawnSync('docker', args, { encoding: 'utf8' }).stdout?.trim() ?? '';
if (docker(['info'], { stdio: 'ignore' }).status !== 0) salirCon('Docker no responde: enciende Docker Desktop y vuelve a correrlo.', 1);
const prefijo = `luma-e2e-hora-${carpeta}-`; // las corridas sin fila: luma-e2e-hora-<carpeta>-<hora>
// Las de esta carpeta, por su etiqueta; las de otras sesiones, por el nombre (las viejas no traen etiqueta).
const nombres = texto(['ps', '--format', '{{.Names}}', '--filter', 'name=luma-e2e-hora-']).split('\n').filter(Boolean);
const propios = [...new Set([...texto(['ps', '--format', '{{.Names}}', '--filter', `label=luma.carpeta=${carpeta}`]).split('\n'), ...nombres.filter((x) => new RegExp(`^${prefijo}\\d+$`).test(x))])].filter(Boolean);
if (propios.length) salirCon(`Ya corre una prueba a otra hora de esta carpeta (${propios.join(', ')}). Espera a que termine o detenla con «docker stop <nombre>».`, 1);
const ajenos = nombres.length - propios.length;
const pedidas = Number(process.env.RED_FILAS ?? 3);
if (!Number.isInteger(pedidas) || pedidas < 1) salirCon(`RED_FILAS no válido: «${process.env.RED_FILAS}».`);
const tope = Math.max(1, Math.min(aCorrer.length, pedidas - ajenos));
if (ajenos) console.log(`› Otras ${ajenos} red(es) corren en Docker (${nombres.filter((x) => !propios.includes(x)).join(', ')}): van ${tope} fila(s) a la vez.`);
const version = require(path.join(raiz, 'node_modules/@playwright/test/package.json')).version;
const imagen = `luma-e2e-hora:${version}`;
if (!texto(['images', '-q', imagen])) console.log(`› Preparando la imagen ${imagen} (la primera vez baja unos 2 GB)…`);
const build = docker(['build', '-q', '--build-arg', `PLAYWRIGHT_VERSION=${version}`, '-t', imagen, path.join(__dirname, 'e2e-hora')]);
if (build.status !== 0) process.exit(build.status ?? 1);

// Nada de la corrida anterior de este lado: las filas viejas se juntarían con las nuevas.
fs.mkdirSync(resultados, { recursive: true });
for (const n of fs.readdirSync(resultados)) {
  if (/^f\d+(\.log)?$/.test(n) || ['instalar', 'base-solo', `fidelidad-${cual}`, `ULTIMA-${cual}.json`].includes(n)) {
    fs.rmSync(path.join(resultados, n), { recursive: true, force: true });
  }
}
/** Borra el volumen de lo compilado de una fila (se vuelve a llenar, compilando en frío, en la corrida siguiente). */
const volumenDe = (g) => `luma-e2e-hora-next-${carpeta}-${g.nombre}`;
const borrarVolumen = (g) => spawnSync('docker', ['volume', 'rm', '-f', volumenDe(g)], { stdio: 'ignore' }).status === 0;
// Con --base no se confía en lo compilado antes: cada fila que va a correr empieza con su volumen limpio.
if (op.base) {
  for (const g of aCorrer) borrarVolumen(g);
  console.log(`› --base: ${aCorrer.length} volumen(es) de lo compilado borrados; esta corrida compila en frío.`);
}
const e2eHora = path.join(__dirname, 'e2e-hora.cjs');
// Sin CAP_SALIDA: la red siempre deja las capturas donde las busca.
// Tope de memoria por contenedor (medido el 2026-12-08: 4,1 a 4,9 GB cada uno); RED_MEMORIA=0 lo quita.
const envBase = { ...process.env, CAPTURAS: '1', TRES_PUNTOS: '1', RED_MEMORIA: process.env.RED_MEMORIA ?? '6g' };
if (envBase.RED_MEMORIA === '0') delete envBase.RED_MEMORIA;
delete envBase.CAP_SALIDA;
delete envBase.SOLO_INSTALAR;
delete envBase.CAPTURAS_INICIO; // solo lo lleva el grupo que lo pide (envDeGrupo)
delete envBase.CAPTURAS_ESCENA_ACCESO; // ídem: solo el grupo de capturas-acceso
delete envBase.CAPTURAS_ESCENA_C15;
delete envBase.E2E_ESCENA_COMPRA; // ídem: solo el grupo de capturas-compra (una variable suelta en la consola no la mete en toda la red)
delete envBase.SIN_INSTALAR;

console.log('› Instalando dependencias una vez para todas las filas…');
const instalar = spawnSync(process.execPath, [e2eHora, RED_HORA], { stdio: 'inherit', env: { ...envBase, RED_FILA: 'instalar', RED_IMAGEN_LISTA: '1', SOLO_INSTALAR: '1' } });
if (instalar.status !== 0) salirCon('No se pudieron instalar las dependencias en el contenedor.', instalar.status ?? 1);
fs.rmSync(path.join(resultados, 'instalar'), { recursive: true, force: true });

// Ctrl+C: la consola ya se lo manda a cada `docker run` (y de ahí al trap de correr.sh). Aquí solo se anota, se
// espera a todos y no se junta ni compara. Matar a los hijos desde aquí dejaría sueltos sus contenedores en Windows.
let interrumpida = false;
process.on('SIGINT', () => {
  if (interrumpida) {
    // El segundo Ctrl+C: se detienen a la fuerza los contenedores de esta carpeta y se sale.
    const quedan = texto(['ps', '-q', '--filter', `label=luma.carpeta=${carpeta}`]).split('\n').filter(Boolean);
    if (quedan.length) docker(['stop', ...quedan], { stdio: 'ignore' });
    process.exit(130);
  }
  console.log('\n› Interrumpida: esperando a que cada fila cierre su contenedor (otro Ctrl+C los detiene a la fuerza)…');
  interrumpida = true;
});

/** Corre un grupo en su contenedor; su salida va a la pantalla con [fN] delante y a test-results-hora/fN.log. */
function correrGrupo(g) {
  return new Promise((resolve) => {
    const inicio = Date.now();
    const registro = fs.createWriteStream(path.join(resultados, `${g.nombre}.log`));
    const args = [e2eHora, RED_HORA, ...argumentosDeGrupo(cual, g.archivos, op.ancho), ...(op.solo !== null ? ['--grep', op.solo] : []), '--reporter=list,json'];
    const hijo = spawn(process.execPath, args, {
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...envBase, ...envDeGrupo(cual, g.archivos), RED_FILA: g.nombre, RED_IMAGEN_LISTA: '1', SIN_INSTALAR: '1', PLAYWRIGHT_JSON_OUTPUT_FILE: '/salida/informe.json' },
    });
    for (const flujo of [hijo.stdout, hijo.stderr]) {
      readline.createInterface({ input: flujo }).on('line', (linea) => {
        registro.write(`${linea}\n`);
        console.log(`[${g.nombre}] ${linea}`);
      });
    }
    hijo.on('close', (codigo) => {
      const minutos = (Date.now() - inicio) / 60000;
      registro.end(() => {
        // Una salida 137 (sin memoria) o un error del caché de Turbopack deja lo compilado a medias: se borra el volumen
        // de esa fila para que la corrida siguiente no arrastre el daño.
        const cache = /turbopack.*(error|panic|corrupt|failed)/i.test(fs.readFileSync(path.join(resultados, `${g.nombre}.log`), 'utf8'));
        if (codigo === 137 || cache) {
          const motivo = codigo === 137 ? 'salió con 137 (sin memoria)' : 'trae un error del caché de Turbopack';
          console.warn(`› ${g.nombre} ${motivo}: ${borrarVolumen(g) ? 'se borró' : 'no se pudo borrar'} ${volumenDe(g)} (la próxima corrida de esa fila compila en frío).`);
        }
        resolve({ ...g, codigo: codigo ?? 1, minutos });
      });
    });
  });
}

/** Del informe json de un grupo: las falladas y la duración de cada prueba ({archivo, proyecto, ms}). */
function leerInforme(g) {
  const archivo = path.join(resultados, g.nombre, 'informe.json');
  if (!fs.existsSync(archivo)) return { falladas: ['(sin informe.json)'], duraciones: [] };
  let informe;
  try {
    informe = JSON.parse(fs.readFileSync(archivo, 'utf8'));
  } catch {
    return { falladas: ['(informe.json ilegible: ¿se quedó sin memoria?)'], duraciones: [] };
  }
  const falladas = [];
  const duraciones = [];
  const recorrer = (suite) => {
    for (const spec of suite.specs ?? []) {
      for (const t of spec.tests ?? []) {
        const ms = (t.results ?? []).reduce((s, r) => s + (r.duration ?? 0), 0);
        duraciones.push({ archivo: path.basename(spec.file ?? suite.file ?? ''), proyecto: t.projectName, ms });
        if (t.status === 'unexpected' || t.status === 'flaky') falladas.push(`${t.projectName} › ${spec.title}`);
      }
    }
    (suite.suites ?? []).forEach(recorrer);
  };
  (informe.suites ?? []).forEach(recorrer);
  return { falladas, duraciones };
}

async function main() {
  const inicio = Date.now();
  const pendientes = [...aCorrer];
  const hechos = [];
  console.log(`› ${cual}: ${reparto}; ${aCorrer.length} fila(s), ${tope} a la vez, a las ${RED_HORA}.`);
  // Las primeras filas arrancan escalonadas (RED_ESCALON, 45 s): si compilan la primera pantalla a la vez, alguna pasa
  // de los 5 s de un expect. Lo compilado se guarda por fila (e2e-hora.cjs), así que a partir de ahí ya no pesa.
  const escalon = Number(process.env.RED_ESCALON ?? 45) * 1000;
  await Promise.all(
    Array.from({ length: tope }, async (_, i) => {
      if (i > 0 && escalon > 0) await new Promise((r) => setTimeout(r, i * escalon));
      while (pendientes.length && !interrumpida) hechos.push(await correrGrupo(pendientes.shift()));
    }),
  );
  if (interrumpida) {
    const quedan = texto(['ps', '-q', '--filter', `label=luma.carpeta=${carpeta}`]).split('\n').filter(Boolean);
    if (quedan.length) docker(['stop', ...quedan], { stdio: 'ignore' });
    salirCon('Red interrumpida: no se junta ni se compara.', 130);
  }

  // La tabla por grupo.
  hechos.sort((a, b) => a.nombre.localeCompare(b.nombre));
  const informes = Object.fromEntries(hechos.map((g) => [g.nombre, leerInforme(g)]));
  console.log(`\nRed de ${cual}: ${((Date.now() - inicio) / 60000).toFixed(1)} min en total`);
  for (const g of hechos) {
    const { falladas } = informes[g.nombre];
    const estado = g.codigo === 0 ? 'bien' : `falló (salida ${g.codigo})`;
    console.log(`  ${g.nombre}  ${g.minutos.toFixed(1)} min  ${estado}  ${g.archivos.join(', ')}`);
    for (const f of falladas) console.log(`      ✗ ${f}`);
  }
  const pruebasOk = hechos.every((g) => g.codigo === 0);
  const registro = { lado: cual, commit, sucio, reparto, modo: op.grupo !== null ? 'grupo' : op.solo !== null ? 'solo' : 'completa', patron: op.solo, grupo: op.grupo, ancho: op.ancho, fecha: new Date().toISOString(), pruebasOk, capturas: [] };
  if (!pruebasOk) {
    for (const g of hechos.filter((x) => x.codigo !== 0)) {
      const lineas = fs.readFileSync(path.join(resultados, `${g.nombre}.log`), 'utf8').trimEnd().split('\n');
      console.error(`\n── Últimas líneas de ${g.nombre} (test-results-hora/${g.nombre}.log) ──\n${lineas.slice(-40).join('\n')}`);
    }
    fs.writeFileSync(ultima, JSON.stringify(registro, null, 2));
    process.exit(1);
  }

  // Juntar las capturas de cada grupo; dos grupos no pueden sacar la misma.
  const deQuien = new Map();
  for (const g of hechos) {
    const suyas = path.join(resultados, g.nombre, 'fidelidad');
    for (const rel of pngs(suyas)) {
      if (deQuien.has(rel)) salirCon(`La captura ${rel} sale en ${deQuien.get(rel)} y en ${g.nombre}: revisa scripts/red-filas.cjs.`, 1);
      deQuien.set(rel, g.nombre);
      copiar(path.join(suyas, rel), path.join(juntas, rel));
    }
  }
  if (!deQuien.size) salirCon('Los contenedores no dejaron capturas.', 1);
  registro.capturas = [...deQuien.keys()].sort();
  fs.writeFileSync(ultima, JSON.stringify(registro, null, 2));
  if (!parcial) {
    fs.mkdirSync(path.dirname(tiempos), { recursive: true });
    fs.writeFileSync(tiempos, JSON.stringify(hechos.flatMap((g) => informes[g.nombre].duraciones), null, 2));
  }

  const comparar = (antes, ahora, diferencias) => {
    fs.rmSync(diferencias, { recursive: true, force: true });
    const cmp = spawnSync(process.execPath, [require.resolve('tsx/cli'), path.join(__dirname, 'comparar-capturas.ts'), antes, ahora, diferencias], {
      stdio: 'inherit',
      env: { ...process.env, TOLERANTE: '0', MAX_PIXELES: '0' },
    });
    return cmp.status ?? 1;
  };
  const commitTxt = path.join(base, 'COMMIT.txt');
  const deLaBase = fs.existsSync(commitTxt) ? fs.readFileSync(commitTxt, 'utf8') : '';

  if (op.base) {
    fs.rmSync(base, { recursive: true, force: true });
    fs.cpSync(juntas, base, { recursive: true });
    fs.writeFileSync(commitTxt, `${commit}\n${sucio ? 'con cambios sin commit' : 'sin cambios sin commit'}\nreparto: ${reparto}\n`);
    console.log(`Base de ${cual} guardada: ${registro.capturas.length} capturas.`);
    process.exit(0);
  }

  if (!fs.existsSync(base)) {
    // Solo con --grupo (sin --base, las demás corridas piden base antes de correr).
    console.log(`Sin base de ${cual}: ${registro.capturas.length} capturas de ${op.grupo} en ${path.relative(raiz, juntas)}; no se compara.`);
    process.exit(0);
  }
  console.log(`Base de ${cual}: ${deLaBase ? deLaBase.trim().replace(/\n/g, ', ') : 'sin COMMIT.txt'}`);
  if (lineaReparto(deLaBase) !== `reparto: ${reparto}`) {
    console.warn(`Ojo: la base salió con otro reparto (${lineaReparto(deLaBase) || 'en fila, sin grupos'}). Las fotos pueden cambiar por eso, no por el código.`);
  }

  if (!parcial) {
    fs.rmSync(path.join(raiz, 'fidelidad', 'despues-diff', `${cual}-solo`), { recursive: true, force: true });
    fs.rmSync(despues, { recursive: true, force: true });
    fs.cpSync(juntas, despues, { recursive: true });
    process.exit(comparar(base, despues, path.join(raiz, 'fidelidad', 'despues-diff', cual)));
  }

  // --solo o --grupo: solo estas capturas, contra las de la base con el mismo nombre; las demás de despues/ no se tocan.
  const subBase = path.join(resultados, 'base-solo');
  for (const rel of registro.capturas) {
    if (fs.existsSync(path.join(base, rel))) copiar(path.join(base, rel), path.join(subBase, rel));
    copiar(path.join(juntas, rel), path.join(despues, rel));
  }
  if (!fs.existsSync(subBase)) salirCon(`Ninguna de las ${registro.capturas.length} capturas está en la base: son nuevas.`, 1);
  const estado = comparar(subBase, juntas, path.join(raiz, 'fidelidad', 'despues-diff', `${cual}-solo`));
  if (op.solo !== null) console.log(
    `\nOjo: con --solo corrieron solo ${registro.capturas.length} capturas, sin las pruebas de antes de su archivo. Si una depende de otra (cancelar después de reservar), puede salir distinta sola; la red completa es la que manda.`,
  );
  process.exit(estado);
}

main();
