import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const { repartir, argumentosDeGrupo, grupoResto, sugerirMinutos, LADOS } = require('../scripts/red-filas.cjs');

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
