/* eslint-disable @typescript-eslint/no-require-imports -- script de Node suelto, sin TypeScript */
// El barrido de la siembra: corre scripts/e2e-prepare.ts (los datos de las pruebas de navegador) a muchas horas y días
// distintos, sin navegador, y dice cuáles combinaciones se rompen. La siembra se arma con la fecha de hoy y la CI corre a
// la hora que le toque: así se ve antes lo que falla un martes a las 20:30 o con la agenda abierta a 30 días.
// Uso: node scripts/siembra-barrido.cjs [--variante normal|abre30|sin-domingo|compra]... [--desde AAAA-MM-DD] [--dias 7]
//        [--horas 08:30,13:00,20:30,23:40] [--a-la-vez N] [--zona UTC]
// Sin --variante corre las cuatro (normal; abre30 = E2E_ABRE_DIAS=30; sin-domingo = E2E_SIN_DOMINGO=1; compra = la escena
// de la compra, E2E_ESCENA_COMPRA=1 con el simulado, como la ponen playwright.config.ts y los grupos «compra» de la CI). --desde es hoy en
// Cancún. --zona es la zona del proceso (por omisión UTC, como Railway; las horas siempre son de Cancún). Solo en Linux (libfaketime): en Windows se corre en el contenedor de scripts/e2e-hora (README, «Pruebas a otra
// hora»). Cada corrida es la siembra dentro de scripts/e2e-hora/a-la-hora.sh, en su propia copia del repo. Sale con 1 si
// alguna falla. En la CI: .github/workflows/ci.yml, trabajo «siembra».
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const raiz = path.resolve(__dirname, '..');
const USO =
  'Uso: node scripts/siembra-barrido.cjs [--variante normal|abre30|sin-domingo|compra]... [--desde AAAA-MM-DD] [--dias 7] [--horas 08:30,13:00,20:30,23:40] [--a-la-vez N] [--zona UTC]';
const VARIANTES = {
  normal: {},
  abre30: { E2E_ABRE_DIAS: '30' },
  'sin-domingo': { E2E_SIN_DOMINGO: '1' },
  // La llave del simulado, inventada en cada barrido (como playwright.config.ts en cada corrida).
  compra: { E2E_ESCENA_COMPRA: '1', PAYMENTS_PROVIDER: 'simulado', PAGOS_SIMULADO_LLAVE: require('node:crypto').randomBytes(24).toString('hex'), PAGOS_SIMULADO_PANTALLA: 'embebido' },
};
// Las variables de las variantes: se quitan del entorno de cada corrida antes de poner las de la suya.
const DE_VARIANTES = new Set(Object.values(VARIANTES).flatMap((v) => Object.keys(v)));
const DIAS_SEMANA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
// Una siembra tarda de 10 a 25 s; con 90 s, aun si todas se colgaran, el trabajo de la CI (tope de 15 min) alcanza a dar la tabla.
const TOPE_MS = 90_000;
// El entorno con que la siembra corre en la CI: el del webServer de playwright.config.ts (DATABASE_URL y PHOTO_DIR los fija ella).
const ENTORNO_E2E = {
  E2E: '1',
  E2E_PORT: '3100',
  BETTER_AUTH_URL: 'http://localhost:3100',
  ALUMNA_HOST: 'reservas.localhost:3100',
  ALUMNA_CODIGO_FIJO: '482917',
  ALUMNA_FILTRADAS_LOCAL: '1',
  GOOGLE_CLIENT_ID: 'e2e',
  GOOGLE_CLIENT_SECRET: 'e2e',
  EMAIL_PROVIDER: 'console',
  PHOTO_STORAGE: 'local',
  PUBLISH_PROVIDER: 'simulado',
  PUBLISH_SIMULATED_SECONDS: '2',
  PUBLISH_SIMULATED_FILE: '.publicar-simulado-e2e',
};
const salirCon = (mensaje, codigo = 2) => {
  console.error(mensaje);
  process.exit(codigo);
};

if (process.platform !== 'linux') {
  salirCon('El barrido usa libfaketime, que es de Linux. Córrelo en el contenedor de scripts/e2e-hora (README, «Pruebas a otra hora»).');
}

// --- Argumentos ---
const hoyCancun = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Cancun' }).format(new Date());
const op = { variantes: [], desde: hoyCancun, dias: 7, horas: ['08:30', '13:00', '20:30', '23:40'], aLaVez: Math.min(os.availableParallelism(), 4), zona: 'UTC' } // medido con 4; más, en una computadora con muchos núcleos, ahoga la memoria;
const args = process.argv.slice(2);
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  const valor = () => {
    const v = args[++i];
    if (v === undefined) salirCon(`Falta el valor de ${a}.\n${USO}`);
    return v;
  };
  if (a === '--variante') {
    const v = valor();
    if (!(v in VARIANTES)) salirCon(`Variante «${v}» desconocida (normal, abre30, sin-domingo o compra).\n${USO}`);
    if (!op.variantes.includes(v)) op.variantes.push(v);
  } else if (a === '--desde') {
    op.desde = valor();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(op.desde) || Number.isNaN(Date.parse(`${op.desde}T00:00:00Z`))) {
      salirCon(`«${op.desde}» no es una fecha (AAAA-MM-DD).\n${USO}`);
    }
  } else if (a === '--dias') {
    op.dias = Number(valor());
    if (!Number.isInteger(op.dias) || op.dias < 1) salirCon(`--dias pide un número entero de 1 en adelante.\n${USO}`);
  } else if (a === '--horas') {
    op.horas = valor().split(',').map((h) => h.trim());
    if (op.horas.length === 0 || op.horas.some((h) => !/^([01]\d|2[0-3]):[0-5]\d$/.test(h))) {
      salirCon(`--horas pide horas como 08:30,13:00 (hora de Cancún).\n${USO}`);
    }
  } else if (a === '--zona') {
    op.zona = valor();
    if (!fs.existsSync(path.join('/usr/share/zoneinfo', op.zona))) salirCon(`--zona pide una zona como UTC o America/Cancun.\n${USO}`);
  } else if (a === '--a-la-vez') {
    op.aLaVez = Number(valor());
    if (!Number.isInteger(op.aLaVez) || op.aLaVez < 1) salirCon(`--a-la-vez pide un número entero de 1 en adelante.\n${USO}`);
  } else {
    salirCon(`No conozco «${a}».\n${USO}`);
  }
}
if (op.variantes.length === 0) op.variantes = Object.keys(VARIANTES);

// --- Combinaciones: cada día por cada hora por cada variante ---
const combinaciones = [];
for (let d = 0; d < op.dias; d++) {
  const dia = new Date(Date.parse(`${op.desde}T00:00:00Z`) + d * 86_400_000);
  const fecha = dia.toISOString().slice(0, 10);
  const nombreDia = DIAS_SEMANA[dia.getUTCDay()];
  for (const hora of op.horas) for (const variante of op.variantes) combinaciones.push({ variante, fecha, nombreDia, hora });
}
const total = combinaciones.length;
const aLaVez = Math.min(op.aLaVez, total);

// --- Copias del repo: la siembra escribe en su carpeta (drizzle/, .pglite-e2e, tests/e2e/fixtures…) ---
const base = path.join(os.tmpdir(), `siembra-barrido-${process.pid}`);
const SIN_COPIAR = new Set(['node_modules', '.git', '.next', 'playwright-report', 'fidelidad']);
const sinCopiar = (nombre) =>
  SIN_COPIAR.has(nombre) || /^(\.pglite|\.fotos|test-results|\.publicar-simulado)/.test(nombre);
const carpetas = [];
for (let k = 0; k < aLaVez; k++) {
  const destino = path.join(base, `c${k}`);
  fs.cpSync(raiz, destino, {
    recursive: true,
    filter: (origen) => path.dirname(origen) !== raiz || !sinCopiar(path.basename(origen)),
  });
  fs.symlinkSync(path.join(raiz, 'node_modules'), path.join(destino, 'node_modules'), 'dir');
  carpetas.push(destino);
}

const hijos = new Set();
let limpio = false;
const limpiar = () => {
  if (limpio) return;
  limpio = true;
  for (const h of hijos) {
    try {
      process.kill(-h.pid, 'SIGKILL');
    } catch {
      // ya terminó
    }
  }
  fs.rmSync(base, { recursive: true, force: true });
};
process.on('exit', limpiar);
for (const senal of ['SIGINT', 'SIGTERM']) process.on(senal, () => process.exit(130));

const aLaHora = path.join(raiz, 'scripts', 'e2e-hora', 'a-la-hora.sh');
const tsx = path.join(raiz, 'node_modules', '.bin', 'tsx');
const corrida = (carpeta, c, indice) =>
  new Promise((resolve) => {
    const env = { ...process.env };
    for (const clave of Object.keys(env)) if (DE_VARIANTES.has(clave) || clave.startsWith('CAPTURAS')) delete env[clave];
    Object.assign(env, ENTORNO_E2E, VARIANTES[c.variante], { ZONA: op.zona });
    const registro = path.join(base, `registro-${indice}.log`);
    const fd = fs.openSync(registro, 'w');
    const inicio = Date.now();
    const vars = Object.entries(VARIANTES[c.variante]).map(([k, v]) => `${k}=${k === 'PAGOS_SIMULADO_LLAVE' ? '…' : v}`).join(' ') || '(sin variables)';
    fs.writeSync(fd, `› ${c.variante} · ${c.fecha} ${c.hora} · ${vars}\n`);
    // En su propio grupo de procesos: si pasa del tope, se mata el árbol entero (bash, tsx y el servidor de la base).
    const hijo = spawn('bash', [aLaHora, `${c.fecha} ${c.hora}`, tsx, 'scripts/e2e-prepare.ts'], {
      cwd: carpeta,
      env,
      stdio: ['ignore', fd, fd],
      detached: true,
    });
    hijos.add(hijo);
    let pasoDelTope = false;
    const reloj = setTimeout(() => {
      pasoDelTope = true;
      try {
        process.kill(-hijo.pid, 'SIGKILL');
      } catch {
        // ya terminó
      }
    }, TOPE_MS);
    let terminado = false;
    // Si spawn falla llegan «error» y «close»: solo cuenta el primero.
    const fin = (codigo, error) => {
      if (terminado) return;
      terminado = true;
      clearTimeout(reloj);
      hijos.delete(hijo);
      fs.closeSync(fd);
      const ok = codigo === 0 && !pasoDelTope && !error;
      const segundos = Math.round((Date.now() - inicio) / 1000);
      console.log(`${ok ? '✓' : '✗'} ${c.variante.padEnd(11)} ${c.fecha} ${c.nombreDia.padEnd(9)} ${c.hora}  ${segundos} s`);
      resolve({ ...c, ok, registro, pasoDelTope, error, codigo });
    };
    hijo.on('error', (e) => fin(1, e));
    hijo.on('close', (codigo) => fin(codigo));
  });

// La primera línea que explica la falla: la del `Error` y, si es de Postgres, su `detail:`.
const explicacion = (texto, r) => {
  if (r.pasoDelTope) return `pasó de ${TOPE_MS / 1000} s y se cortó`;
  if (r.error) return `no arrancó: ${r.error.message}`;
  const lineas = texto.split('\n').map((l) => l.trim());
  const error = lineas.find((l) => /Error/.test(l));
  const detalle = lineas.find((l) => /^detail:/i.test(l) || /^"?detail"?:/i.test(l));
  const corto = error && error.length > 160 ? `${error.slice(0, 160)}…` : error;
  return [corto, detalle].filter(Boolean).join(' · ') || `salió con código ${r.codigo}`;
};

(async () => {
  const inicio = Date.now();
  console.log(
    `Barrido de la siembra: ${total} combinaciones (${op.dias} día(s) desde ${op.desde} × ${op.horas.length} hora(s) × ${op.variantes.length} variante(s)), ${aLaVez} a la vez, el proceso en ${op.zona}.`,
  );
  const resultados = [];
  let siguiente = 0;
  await Promise.all(
    carpetas.map(async (carpeta) => {
      while (siguiente < total) {
        const i = siguiente++;
        resultados[i] = await corrida(carpeta, combinaciones[i], i);
      }
    }),
  );

  const fallas = resultados.filter((r) => !r.ok);
  const minutos = ((Date.now() - inicio) / 60_000).toFixed(1);
  console.log(`\n${total - fallas.length} de ${total} pasaron, ${fallas.length} fallaron (${minutos} min).`);

  const tabla = [];
  for (const r of fallas) {
    const texto = fs.readFileSync(r.registro, 'utf8');
    const motivo = explicacion(texto, r);
    const cuando = `${r.variante}, ${r.nombreDia} ${r.fecha} ${r.hora}`;
    console.log(`::error::La siembra falla (${cuando}): ${motivo}`);
    console.log(`::group::Registro de ${cuando} (últimas 60 líneas)`);
    console.log(texto.trimEnd().split('\n').slice(-60).join('\n'));
    console.log('::endgroup::');
    tabla.push(`| ${r.variante} | ${r.nombreDia} ${r.fecha} | ${r.hora} | ${motivo.replace(/\|/g, '\\|')} |`);
  }
  if (process.env.GITHUB_STEP_SUMMARY) {
    const resumen =
      fallas.length === 0
        ? `### Siembra a otras horas (horas de Cancún, el proceso en ${op.zona})\n\n${total} de ${total} pasaron (${minutos} min).\n`
        : `### Siembra a otras horas (horas de Cancún, el proceso en ${op.zona})\n\n${total - fallas.length} de ${total} pasaron; fallaron ${fallas.length} (${minutos} min).\n\n| Variante | Día | Hora | Qué dice |\n|---|---|---|---|\n${tabla.join('\n')}\n`;
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, resumen);
  }
  limpiar();
  process.exit(fallas.length > 0 ? 1 : 0);
})();
