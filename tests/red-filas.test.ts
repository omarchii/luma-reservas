import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const { repartir, gruposDe, envDeGrupo, argumentosDeGrupo, grupoResto, matrizCI, sugerirMinutos, LADOS, DE_CAPTURAS } = require('../scripts/red-filas.cjs');

const piezas = [
  { nombre: 'a', minutos: 8 }, { nombre: 'b', minutos: 5 }, { nombre: 'c', minutos: 3 },
  { nombre: 'd', minutos: 3 }, { nombre: 'e', minutos: 1 },
];
describe('repartir', () => {
  it('la más larga al grupo más corto, siempre igual', () => {
    expect(repartir(piezas, 3)).toEqual([['a'], ['b', 'e'], ['c', 'd']]);
    expect(repartir(piezas, 3)).toEqual(repartir([...piezas].reverse(), 3));
  });
  it('con 1 grupo van todas; nunca más grupos que piezas', () => {
    expect(repartir(piezas, 1)).toEqual([['a', 'b', 'c', 'd', 'e']]);
    expect(repartir(piezas.slice(0, 2), 4)).toHaveLength(2);
  });
  it('empates por nombre', () => {
    expect(repartir([{ nombre: 'y', minutos: 2 }, { nombre: 'x', minutos: 2 }], 2)).toEqual([['x'], ['y']]);
  });
});
describe('argumentosDeGrupo', () => {
  it('alumna: sus proyectos y un filtro exacto por archivo', () => {
    expect(argumentosDeGrupo('alumna', ['capturas.alumna.ts', 'capturas-2c.alumna.ts'])).toEqual([
      '--project=alumna-preparar', '--project=alumna-telefono', '--project=alumna-computadora',
      'tests/e2e/capturas\\.alumna\\.ts$', 'tests/e2e/capturas-2c\\.alumna\\.ts$',
    ]);
  });
  it('panel: sus proyectos y su archivo', () => {
    expect(argumentosDeGrupo('panel', ['capturas-panel.spec.ts'])).toEqual([
      '--project=preparar', '--project=computadora', '--project=telefono', 'tests/e2e/capturas-panel\\.spec\\.ts$',
    ]);
  });
});
describe('grupoResto', () => {
  it('lo que no está en la lista', () => {
    expect(grupoResto('alumna', ['capturas-2d.alumna.ts', 'capturas-nueva.alumna.ts', 'capturas-comun.ts'])).toEqual(['capturas-nueva.alumna.ts']);
  });
});
describe('sugerirMinutos', () => {
  it('suma por pieza y redondea a décimas', () => {
    expect(sugerirMinutos('alumna', [
      { archivo: 'capturas-2d.alumna.ts', proyecto: 'alumna-telefono', ms: 240000 },
      { archivo: 'capturas-2d.alumna.ts', proyecto: 'alumna-computadora', ms: 246000 },
      { archivo: 'alumna.setup.ts', proyecto: 'alumna-preparar', ms: 72000 },
    ])).toEqual({ 'capturas-2d.alumna.ts': 8.1 });
  });
});
it('los datos de cada lado tienen grupos válidos', () => {
  for (const lado of Object.values(LADOS) as { grupos: number; piezas: unknown[] }[]) {
    expect(lado.grupos).toBeGreaterThanOrEqual(1);
    expect(lado.grupos).toBeLessThanOrEqual(lado.piezas.length);
  }
});

// --- El reparto de la CI (.github/workflows/red.yml) y el ancho de un grupo ---
type Trabajo = { lado: string; grupo: string; ancho: string; archivos: string[] };
const ANCHOS_DE_LA_RED = ['telefono', 'computadora'];
const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const archivosE2e = () => readdirSync(RAIZ + 'tests/e2e');
const deCapturas = (lado: string) => archivosE2e().filter((a) => DE_CAPTURAS[lado].test(a));
const existe = (archivo: string) => existsSync(RAIZ + 'tests/e2e/' + archivo);
/** Las piezas de la alumna con su escena (sus propios datos): cada una, sola en su grupo, con su `env`. */
const ESCENAS: Record<string, Record<string, string>> = {
  'capturas-acceso.alumna.ts': { CAPTURAS_ESCENA_ACCESO: '1', CAPTURAS_ESCENA_C15: '1' },
  'capturas-compra.alumna.ts': { E2E_ESCENA_COMPRA: '1' },
};

describe('el reparto local no cambia', () => {
  // El 2026-12-11 entró capturas-4c: el reparto cambió a propósito y las bases de antes ya no sirven para comparar.
  it('la alumna sigue en 3 grupos, los de siempre (las bases locales dependen de esto)', () => {
    const deSiempre = [
      ['capturas-2d.alumna.ts', 'capturas-tres-puntos.alumna.ts'],
      ['capturas-2e.alumna.ts', 'capturas-2f.alumna.ts', 'capturas-paginas.alumna.ts', 'capturas.alumna.ts'],
      ['capturas-2c.alumna.ts', 'capturas-2e-avisos.alumna.ts', 'capturas-4c.alumna.ts'],
    ];
    // Las piezas con datos propios (capturas-acceso) no entran en el reparto: van solas, al final.
    expect(repartir(LADOS.alumna.piezas.filter((p: { env?: object }) => !p.env), LADOS.alumna.grupos)).toEqual(deSiempre);
    // Las escenas van solas, al final; una marcada `pendiente` (capturas-compra, hasta que T9 la escriba) no saca grupo.
    const pendientes = new Set(LADOS.alumna.piezas.filter((p: { pendiente?: boolean }) => p.pendiente).map((p: { nombre: string }) => p.nombre));
    const escenas = Object.keys(ESCENAS).filter((a) => !pendientes.has(a)).map((a) => [a]);
    expect(gruposDe('alumna').map((g: Trabajo) => g.archivos)).toEqual([...deSiempre, ...escenas]);
    expect(gruposDe('alumna').every((g: Trabajo) => g.ancho === '')).toBe(true);
    expect(LADOS.alumna.grupos).toBe(3);
  });
  it('el panel, dos grupos: el de siempre, igual, y el Inicio con sus datos, solo en el suyo', () => {
    const dos = [{ archivos: ['capturas-panel.spec.ts'], ancho: '' }, { archivos: ['capturas-panel-inicio.spec.ts'], ancho: '' }];
    for (const n of [1, 2, 4]) expect(gruposDe('panel', { n })).toEqual(dos);
    expect(gruposDe('panel', { ci: true })).toEqual(dos);
  });
  it('solo el grupo del Inicio siembra sus datos: ni las demás fotos del panel ni las de la alumna los ven', () => {
    expect(envDeGrupo('panel', ['capturas-panel-inicio.spec.ts'])).toEqual({ CAPTURAS_INICIO: '1' });
    expect(envDeGrupo('panel', ['capturas-panel.spec.ts'])).toEqual({});
    for (const [archivo, env] of Object.entries(ESCENAS)) expect(envDeGrupo('alumna', [archivo])).toEqual(env);
    for (const g of [...gruposDe('alumna'), ...gruposDe('alumna', { ci: true })]) {
      const escena = g.archivos.find((a: string) => a in ESCENAS);
      expect(envDeGrupo('alumna', g.archivos)).toEqual(escena ? ESCENAS[escena] : {});
      // Cada escena va sola: ningún otro archivo comparte grupo con ella, ni en la computadora ni en la CI.
      if (escena) expect(g.archivos).toEqual([escena]);
    }
    expect(envDeGrupo('panel', ['capturas-nueva.spec.ts'])).toEqual({});
  });
});

it('lo marcado `pendiente` todavía no existe y no saca grupo; todo lo demás existe (quien escribe el archivo quita la marca)', () => {
  type Pieza = { nombre: string; pendiente?: boolean };
  type GrupoCI = { archivos: string[]; pendiente?: boolean };
  for (const [lado, l] of Object.entries(LADOS) as [string, { piezas: Pieza[]; gruposCI?: GrupoCI[] }][]) {
    for (const p of l.piezas) expect(existe(p.nombre), `${lado} ${p.nombre}${p.pendiente ? ' (pendiente)' : ''}`).toBe(!p.pendiente);
    for (const g of l.gruposCI ?? []) for (const a of g.archivos) expect(existe(a), `${lado} CI ${a}${g.pendiente ? ' (pendiente)' : ''}`).toBe(!g.pendiente);
    for (const g of [...gruposDe(lado), ...gruposDe(lado, { ci: true })]) for (const a of g.archivos) expect(existe(a), `${lado} ${a}`).toBe(true);
  }
});

describe('matrizCI', () => {
  // Cuántos trabajos sacan este archivo en este ancho: un grupo sin ancho corre los dos.
  const cuantos = (matriz: Trabajo[], archivo: string, ancho: string) => matriz.filter((t) => t.archivos.includes(archivo) && (t.ancho === '' || t.ancho === ancho)).length;

  it('cada archivo de capturas de la alumna sale exactamente una vez por ancho', () => {
    const archivos = deCapturas('alumna');
    expect(archivos.length).toBeGreaterThan(0);
    const matriz: Trabajo[] = matrizCI('alumna', archivosE2e());
    for (const archivo of archivos) for (const ancho of ANCHOS_DE_LA_RED) expect(cuantos(matriz, archivo, ancho), `${archivo} ${ancho}`).toBe(1);
    // Y no corre nada que no exista.
    for (const archivo of matriz.flatMap((t) => t.archivos)) expect(archivos).toContain(archivo);
    // Un archivo no puede ir dos veces en el mismo trabajo.
    for (const t of matriz) expect(new Set(t.archivos).size).toBe(t.archivos.length);
  });
  it('un archivo nuevo que no está en la lista va a un grupo «resto» en los dos anchos, una sola vez', () => {
    const archivos = [...archivosE2e(), 'capturas-nueva.alumna.ts'];
    const matriz: Trabajo[] = matrizCI('alumna', archivos);
    const resto = matriz[matriz.length - 1];
    expect(resto.archivos).toEqual(['capturas-nueva.alumna.ts']);
    expect(resto.ancho).toBe('');
    for (const ancho of ANCHOS_DE_LA_RED) expect(cuantos(matriz, 'capturas-nueva.alumna.ts', ancho)).toBe(1);
    for (const archivo of deCapturas('alumna')) for (const ancho of ANCHOS_DE_LA_RED) expect(cuantos(matriz, archivo, ancho)).toBe(1);
    expect(grupoResto('alumna', archivos, true)).toEqual(['capturas-nueva.alumna.ts']);
  });
  it('la CI usa 9 trabajos de la alumna o menos, también con un grupo «resto»', () => {
    // 9 desde el 2026-12-20, con el OK del usuario: 8 grupos fijos (capturas-compra no se puede juntar por su escena) y el resto.
    expect(matrizCI('alumna', archivosE2e()).length).toBeLessThanOrEqual(9);
    expect(matrizCI('alumna', [...archivosE2e(), 'capturas-nueva.alumna.ts']).length).toBeLessThanOrEqual(9);
  });
  it('los trabajos se llaman f1, f2… sin saltos y solo parten por un ancho que existe', () => {
    const matriz: Trabajo[] = matrizCI('alumna', archivosE2e());
    expect(matriz.map((t) => t.grupo)).toEqual(matriz.map((_, i) => `f${i + 1}`));
    for (const t of matriz) expect(['', ...ANCHOS_DE_LA_RED]).toContain(t.ancho);
  });
  it('las capturas del muestrario de piezas, las del Inicio y de Clases junto al dibujo y las de Ajustes y Permisos con sus datos no van en la red', () => {
    const archivos = [
      'capturas-piezas-boleto.spec.ts',
      'capturas-inicio.spec.ts',
      'capturas-inicio-puesto.spec.ts',
      'capturas-clases-dia.spec.ts',
      'capturas-ajustes-horario.spec.ts',
      'capturas-permisos.spec.ts',
      'capturas-puesto.spec.ts',
      'capturas-nueva.spec.ts',
    ];
    expect(grupoResto('panel', archivos, true)).toEqual(['capturas-nueva.spec.ts']);
  });

  it('el panel, en dos trabajos sin partir por ancho; el primero, el de siempre; las capturas nuevas, en el «resto» al final', () => {
    const matriz: Trabajo[] = matrizCI('panel', archivosE2e());
    expect(matriz.slice(0, 2)).toEqual([
      { lado: 'panel', grupo: 'f1', ancho: '', archivos: ['capturas-panel.spec.ts'] },
      { lado: 'panel', grupo: 'f2', ancho: '', archivos: ['capturas-panel-inicio.spec.ts'] },
    ]);
    // Sin contar a mano los archivos del resto: crecen con cada rama (CLAUDE.md, pruebas y uniones, regla 10).
    const resto = grupoResto('panel', archivosE2e(), true);
    expect(matriz.slice(2)).toEqual(resto.length ? [{ lado: 'panel', grupo: 'f3', ancho: '', archivos: resto }] : []);
  });
  it('lo que la CI sabe de cada archivo está en la lista de piezas (los minutos de la computadora)', () => {
    const piezas = LADOS.alumna.piezas.map((p: { nombre: string }) => p.nombre);
    for (const g of LADOS.alumna.gruposCI) for (const a of g.archivos) expect(piezas).toContain(a);
  });
});

describe('argumentosDeGrupo con ancho', () => {
  it('solo la preparación y ese ancho', () => {
    expect(argumentosDeGrupo('alumna', ['capturas-2d.alumna.ts'], 'telefono')).toEqual([
      '--project=alumna-preparar', '--project=alumna-telefono', 'tests/e2e/capturas-2d\\.alumna\\.ts$',
    ]);
    expect(argumentosDeGrupo('alumna', ['capturas-2d.alumna.ts'], 'computadora')).toEqual([
      '--project=alumna-preparar', '--project=alumna-computadora', 'tests/e2e/capturas-2d\\.alumna\\.ts$',
    ]);
  });
  it('sin ancho, los tres proyectos de siempre; el panel no se parte por ancho', () => {
    expect(argumentosDeGrupo('alumna', ['x.alumna.ts'], null)).toHaveLength(4);
    expect(() => argumentosDeGrupo('panel', ['capturas-panel.spec.ts'], 'telefono')).toThrow();
  });
});

describe('red.cjs rechaza --ancho donde no vale', () => {
  // Estas salen en la lectura de los argumentos, antes de tocar Docker.
  const correr = (...args: string[]) => spawnSync(process.execPath, ['scripts/red.cjs', ...args], { cwd: RAIZ, encoding: 'utf8' });
  it.each([
    ['sin --grupo', ['alumna', '--ancho', 'telefono']],
    ['con --solo', ['alumna', '--grupo', 'f1', '--solo', 'x', '--ancho', 'telefono']],
    ['con --base', ['alumna', '--base', '--grupo', 'f1', '--ancho', 'telefono']],
    ['con --aceptar', ['alumna', '--aceptar', '--ancho', 'telefono']],
    ['con --repartir', ['alumna', '--repartir', '--ancho', 'telefono']],
    ['en el panel', ['panel', '--grupo', 'f1', '--ancho', 'telefono']],
    ['con un ancho que no existe', ['alumna', '--grupo', 'f1', '--ancho', 'tableta']],
    ['sin valor', ['alumna', '--grupo', 'f1', '--ancho']],
  ])('%s', (_caso, args) => {
    const r = correr(...args);
    expect(r.status).toBe(2);
    expect(r.stderr).toContain('Uso: pnpm red');
  });
});
