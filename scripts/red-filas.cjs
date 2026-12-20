// Las filas de la red (pnpm red): en qué grupos fijos se parte cada lado. Los minutos son los medidos (TIEMPOS.json
// de una corrida; pnpm red <lado> --repartir los sugiere). Cambiar minutos, piezas o grupos cambia qué datos ve cada
// foto: pide base nueva. RED_FILAS (en red.cjs) solo dice cuántos grupos corren a la vez; el reparto no cambia.
// La CI (.github/workflows/red.yml) usa otro reparto, `gruposCI`, con más máquinas y alguna partida por ancho: no
// toca el de la computadora (RED_REPARTO=ci en red.cjs lo pide; sin eso, nada cambia).
/* eslint-disable-next-line @typescript-eslint/no-require-imports -- script de Node suelto, sin TypeScript (como red.cjs) */
const { existsSync } = require('node:fs');
/* eslint-disable-next-line @typescript-eslint/no-require-imports -- igual */
const path = require('node:path');

const LADOS = {
  alumna: {
    grupos: 3, // medido el 2026-12-08: 35 min en fila, 12,6 con 3 (11,7 GB); con 4 no baja (el 2d solo tarda 12,6)
    proyectos: ['alumna-preparar', 'alumna-telefono', 'alumna-computadora'],
    preparar: 'alumna-preparar',
    anchos: { telefono: 'alumna-telefono', computadora: 'alumna-computadora' },
    piezas: [ // minutos de red-alumna-2.log (2026-12-08), los dos anchos juntos
      { nombre: 'capturas-2d.alumna.ts', minutos: 8.0 },
      { nombre: 'capturas-2e.alumna.ts', minutos: 5.1 },
      { nombre: 'capturas-2e-avisos.alumna.ts', minutos: 3.2 },
      { nombre: 'capturas-2f.alumna.ts', minutos: 3.0 },
      { nombre: 'capturas-2c.alumna.ts', minutos: 2.4 },
      { nombre: 'capturas-tres-puntos.alumna.ts', minutos: 1.2 },
      { nombre: 'capturas-paginas.alumna.ts', minutos: 0.9 },
      { nombre: 'capturas.alumna.ts', minutos: 0.8 },
      { nombre: 'capturas-4c.alumna.ts', minutos: 4.5 }, // las de 768, 360, 1024 y 1440 (2026-12-11)
      // El acceso con la escena del dibujo (scripts/e2e-datos-escena-acceso.ts): el Horario de detrás de Entrar y de «Crea tu
      // cuenta», y la Sofía de Tu cuenta y del caso 15. Sus datos cambiarían las fotos de las demás (coaches, clases, fotos
      // de equipo): va sola, en su contenedor y con su base. Minutos por medir en la primera corrida.
      { nombre: 'capturas-acceso.alumna.ts', minutos: 2, env: { CAPTURAS_ESCENA_ACCESO: '1', CAPTURAS_ESCENA_C15: '1' } },
      // La compra con la escena del dibujo (scripts/e2e-datos-escena-compra.ts): enciende el cobro en línea, siembra sus
      // compras y cambia la coach y la foto de las clases de las 10:00. Va sola, como la del acceso. Minutos por medir.
      { nombre: 'capturas-compra.alumna.ts', minutos: 3, env: { E2E_ESCENA_COMPRA: '1' } },
    ],
    // El reparto de la CI. Minutos medidos en la CI (computadora / teléfono): 2d 5,8 / 6,2; 2e 3,0 / 2,0;
    // 2e-avisos 1,6 / 1,5; 2f 1,4 / 1,5; 2c 1,1 / 1,3; tres-puntos 1,0 / 0,1; páginas 0,4 / 0,4; capturas 0,4 / 0,4.
    // El 2d es lo que más tarda (12 min junto) y no se parte por archivo: se parte por ancho (6,2 y 5,8). Lo demás va
    // entero (los dos anchos juntos, que comparten lo que compila el servidor) en máquinas que no pasen de ~5,6 min,
    // para que la más larga sea la del 2d: 6 máquinas con la de la 4c (más una «resto» si aparece un archivo que no está aquí).
    //   2d teléfono 6,2 · 2d computadora 5,8 · 2e 5,0 · 2e-avisos + 2c 5,5 · 2f + tres-puntos + páginas + capturas 5,6
    // Ninguna prueba de computadora depende de lo que deje la de teléfono (cada ancho usa sus propias alumnas, o las
    // comparten sin dejar rastro), así que partir por ancho no cambia lo que pasa; sí cambian las fotos de lo que antes
    // mostraba lo que había hecho el otro ancho (la CI compara antes y después con este mismo reparto).
    gruposCI: [
      { archivos: ['capturas-2d.alumna.ts'], ancho: 'telefono' },
      { archivos: ['capturas-2d.alumna.ts'], ancho: 'computadora' },
      { archivos: ['capturas-2e.alumna.ts'] },
      { archivos: ['capturas-2c.alumna.ts', 'capturas-2e-avisos.alumna.ts'] },
      { archivos: ['capturas-2f.alumna.ts', 'capturas-paginas.alumna.ts', 'capturas-tres-puntos.alumna.ts', 'capturas.alumna.ts'] },
      { archivos: ['capturas-4c.alumna.ts'] },
      { archivos: ['capturas-acceso.alumna.ts'] }, // con la escena del dibujo (env en `piezas`); sola, para no mover otras fotos
      { archivos: ['capturas-compra.alumna.ts'] }, // la escena de la compra (env en `piezas`); sola, igual
    ],
  },
  panel: {
    grupos: 1, // un solo archivo con los datos de siempre: no se parte
    proyectos: ['preparar', 'computadora', 'telefono'],
    piezas: [
      { nombre: 'capturas-panel.spec.ts', minutos: 1.3 },
      // El Inicio con sus datos (scripts/e2e-inicio.ts), en su propio contenedor: sembrarlos en el de arriba movería
      // «Ver como», los avisos, el buscador y las cuentas.
      { nombre: 'capturas-panel-inicio.spec.ts', minutos: 1, env: { CAPTURAS_INICIO: '1' } },
    ],
  },
};

/**
 * Una pieza o un grupo de la CI con un archivo que todavía no existe (lo suma la tarea que lo escribe, como
 * capturas-compra, T9) no saca grupo: Playwright fallaría con «No tests found» y la red se caería por él.
 */
const existe = (archivo) => existsSync(path.join(__dirname, '..', 'tests', 'e2e', archivo));

const escapar = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const filtro = (archivo) => `tests/e2e/${escapar(archivo)}$`;

/** Reparte las piezas en n grupos: la más larga al grupo con menos minutos (empates por nombre y por número de grupo). */
function repartir(piezas, n) {
  const orden = [...piezas].sort((a, b) => b.minutos - a.minutos || a.nombre.localeCompare(b.nombre));
  const grupos = Array.from({ length: Math.max(1, Math.min(n, piezas.length)) }, () => ({ minutos: 0, nombres: [] }));
  for (const p of orden) {
    const g = grupos.reduce((menor, x) => (x.minutos < menor.minutos ? x : menor));
    g.minutos += p.minutos;
    g.nombres.push(p.nombre);
  }
  return grupos.map((g) => g.nombres.sort((a, b) => a.localeCompare(b)));
}

/**
 * Los grupos de un lado, `{ archivos, ancho }` (ancho '' es los dos). Con `ci` y si el lado tiene `gruposCI`, los de la
 * CI; si no, el reparto por minutos en `n` grupos (los de siempre; `n` es lado.grupos por omisión). Una pieza con `env`
 * pide otros datos: va siempre sola, en su grupo, al final. Las piezas con `env` y los grupos de la CI cuyo archivo aún no
 * existe se saltan (`existe`).
 */
function gruposDe(lado, { ci = false, n = LADOS[lado].grupos } = {}) {
  const l = LADOS[lado];
  if (ci && l.gruposCI) {
    return l.gruposCI.filter((g) => g.archivos.every(existe)).map((g) => ({ archivos: [...g.archivos].sort((a, b) => a.localeCompare(b)), ancho: g.ancho ?? '' }));
  }
  const juntos = repartir(l.piezas.filter((p) => !p.env), n);
  const solas = l.piezas.filter((p) => p.env && existe(p.nombre)).map((p) => [p.nombre]);
  return [...juntos, ...solas].map((archivos) => ({ archivos, ancho: '' }));
}

/** Lo que un grupo le pide de más al servidor (sus datos): el `env` de sus piezas. */
const envDeGrupo = (lado, archivos) => Object.assign({}, ...LADOS[lado].piezas.filter((p) => archivos.includes(p.nombre)).map((p) => p.env ?? {}));

/** Los argumentos de `playwright test` para un grupo de un lado; con `ancho`, solo la preparación y ese ancho. */
function argumentosDeGrupo(lado, nombres, ancho = null) {
  const l = LADOS[lado];
  let proyectos = l.proyectos;
  if (ancho !== null) {
    if (!l.anchos?.[ancho]) throw new Error(`${lado} no se parte por ancho «${ancho}»`);
    proyectos = [l.preparar, l.anchos[ancho]];
  }
  return [...proyectos.map((p) => `--project=${p}`), ...nombres.map(filtro)];
}

// Las capturas del muestrario de piezas (`capturas-piezas-*`) no son pantallas de la app. Las del Inicio (`capturas-inicio`
// y `capturas-inicio-*`) y las de Clases (`capturas-clases-*`, con CAPTURAS_CLASES) son para ponerlas junto al dibujo, y
// las de Alumnas (`capturas-alumnas-*`, con CAPTURAS_ALUMNAS) y las de Ajustes y Permisos (`capturas-ajustes-*`,
// `capturas-permisos`, `capturas-puesto`, con CAPTURAS_AJUSTES) piden sus propios datos: no van en la red. El Inicio de
// la red es el de `capturas-panel` (sin datos) y el de `capturas-panel-inicio` (con ellos).
// Fuera de la Red, como las de Ajustes del panel: las fotos de comparación con el dibujo de D1 (tira larga, pide
// E2E_ABRE_DIAS) y D2 (/textos, pide CAPTURAS_AJUSTES); sin sus variables se saltan y no dejarían foto (2026-12-13).
const DE_CAPTURAS = { alumna: /^capturas(?!-textos\.|-tira-larga\.).*\.alumna\.ts$/, panel: /^capturas(?!-piezas-|-inicio[.-]|-clases-|-alumnas-|-ajustes-|-permisos\.|-puesto\.).*\.spec\.ts$/ };

/**
 * Archivos de capturas del lado que no están en la lista (van a un grupo «resto», al final, en los dos anchos). Con `ci`,
 * la lista es la de `gruposCI` (si el lado la tiene): ninguna foto se queda sin máquina.
 */
function grupoResto(lado, archivos, ci = false) {
  const l = LADOS[lado];
  const conocidas = new Set(ci && l.gruposCI ? l.gruposCI.flatMap((g) => g.archivos) : l.piezas.map((p) => p.nombre));
  return archivos.filter((a) => DE_CAPTURAS[lado].test(a) && !conocidas.has(a)).sort();
}

/** Lo que corre la CI en un lado, un trabajo por renglón: `{ lado, grupo: 'fN', ancho, archivos }`, con el «resto» al final. */
function matrizCI(lado, archivos) {
  const gs = gruposDe(lado, { ci: true });
  const resto = grupoResto(lado, archivos, true);
  if (resto.length) gs.push({ archivos: resto, ancho: '' });
  return gs.map((g, i) => ({ lado, grupo: `f${i + 1}`, ancho: g.ancho, archivos: g.archivos }));
}

/** Minutos por archivo de capturas a partir de las duraciones de una corrida ({archivo, proyecto, ms}); sin los de preparar. */
function sugerirMinutos(lado, duraciones) {
  const suma = {};
  for (const d of duraciones) {
    if (!DE_CAPTURAS[lado].test(d.archivo)) continue;
    suma[d.archivo] = (suma[d.archivo] ?? 0) + d.ms;
  }
  return Object.fromEntries(Object.entries(suma).map(([k, ms]) => [k, Math.round(ms / 6000) / 10]));
}

module.exports = { LADOS, DE_CAPTURAS, repartir, gruposDe, envDeGrupo, argumentosDeGrupo, grupoResto, matrizCI, sugerirMinutos };
