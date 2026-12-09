// Las filas de la red (pnpm red): en qué grupos fijos se parte cada lado. Los minutos son los medidos (TIEMPOS.json
// de una corrida; pnpm red <lado> --repartir los sugiere). Cambiar minutos, piezas o grupos cambia qué datos ve cada
// foto: pide base nueva. RED_FILAS (en red.cjs) solo dice cuántos grupos corren a la vez; el reparto no cambia.
const LADOS = {
  alumna: {
    grupos: 3, // medido el 2026-12-08: 35 min en fila, 12,6 con 3 (11,7 GB); con 4 no baja (el 2d solo tarda 12,6)
    proyectos: ['alumna-preparar', 'alumna-telefono', 'alumna-computadora'],
    piezas: [ // minutos de red-alumna-2.log (2026-12-08), los dos anchos juntos
      { nombre: 'capturas-2d.alumna.ts', minutos: 8.0 },
      { nombre: 'capturas-2e.alumna.ts', minutos: 5.1 },
      { nombre: 'capturas-2e-avisos.alumna.ts', minutos: 3.2 },
      { nombre: 'capturas-2f.alumna.ts', minutos: 3.0 },
      { nombre: 'capturas-2c.alumna.ts', minutos: 2.4 },
      { nombre: 'capturas-tres-puntos.alumna.ts', minutos: 1.2 },
      { nombre: 'capturas-paginas.alumna.ts', minutos: 0.9 },
      { nombre: 'capturas.alumna.ts', minutos: 0.8 },
    ],
  },
  panel: {
    grupos: 1, // un solo archivo: no se parte
    proyectos: ['preparar', 'computadora', 'telefono'],
    piezas: [{ nombre: 'capturas-panel.spec.ts', minutos: 1.3 }],
  },
};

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

/** Los argumentos de `playwright test` para un grupo de un lado. */
function argumentosDeGrupo(lado, nombres) {
  return [...LADOS[lado].proyectos.map((p) => `--project=${p}`), ...nombres.map(filtro)];
}

const DE_CAPTURAS = { alumna: /^capturas.*\.alumna\.ts$/, panel: /^capturas.*\.spec\.ts$/ };

/** Archivos de capturas del lado que no están en la lista (van a un grupo «resto», al final). */
function grupoResto(lado, archivos) {
  const conocidas = new Set(LADOS[lado].piezas.map((p) => p.nombre));
  return archivos.filter((a) => DE_CAPTURAS[lado].test(a) && !conocidas.has(a)).sort();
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

module.exports = { LADOS, DE_CAPTURAS, repartir, argumentosDeGrupo, grupoResto, sugerirMinutos };
