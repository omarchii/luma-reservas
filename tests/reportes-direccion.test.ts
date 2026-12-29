import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { hrefReporte, leerPeriodo } from '@/lib/panel/reportes/direccion';
import { periodoDe, type Seleccion } from '@/lib/reportes/periodo-fechas';

/* La dirección de los reportes con periodo (plan de R2, T3; spec 4b §4). Hoy es viernes 12 de marzo de 2027. */

const HOY = '2027-03-12';
const de = (s: Seleccion) => periodoDe(s, HOY);
const ESTE_MES = de({ tipo: 'mes', dia: HOY });

describe('leerPeriodo', () => {
  it('sin nada, este mes hasta hoy', () => {
    expect(leerPeriodo({}, HOY)).toEqual(ESTE_MES);
    expect(ESTE_MES).toMatchObject({ desde: '2027-03-01', hasta: HOY, fin: '2027-03-31', enCurso: true });
  });

  it('la semana, el mes y las dos fechas', () => {
    expect(leerPeriodo({ semana: '2027-03-08' }, HOY)).toEqual(de({ tipo: 'semana', dia: '2027-03-08' }));
    expect(leerPeriodo({ mes: '2027-02' }, HOY)).toMatchObject({ tipo: 'mes', desde: '2027-02-01', hasta: '2027-02-28', enCurso: false });
    expect(leerPeriodo({ desde: '2027-02-15', hasta: '2027-03-05' }, HOY)).toMatchObject({ tipo: 'fechas', desde: '2027-02-15', hasta: '2027-03-05' });
    // Repetido en la dirección, vale el primero.
    expect(leerPeriodo({ mes: ['2027-02', '2027-01'] }, HOY)).toMatchObject({ desde: '2027-02-01' });
  });

  it('lo que no se entiende es este mes', () => {
    const raras: Record<string, string | string[] | undefined>[] = [
      { semana: '2027-02-30' }, { semana: '' }, { semana: 'x' }, { semana: '2027-03-15' }, { semana: [] },
      { mes: '2027-13' }, { mes: '2027-02-15' }, { mes: '2027-04' }, { mes: '0001-01' }, { mes: 'febrero' },
      { desde: '2027-02-15' }, { hasta: '2027-03-05' }, { desde: '2027-03-05', hasta: '2027-02-15' }, { desde: '2026-03-02', hasta: '2027-03-05' },
      { otra: '1' },
    ];
    for (const sp of raras) expect(leerPeriodo(sp, HOY), JSON.stringify(sp)).toEqual(ESTE_MES);
  });
});

describe('hrefReporte', () => {
  it('sin periodo, la página sola: este mes', () => {
    expect(hrefReporte('clases', null)).toBe('/panel/reportes/clases');
    expect(hrefReporte('paquetes', null)).toBe('/panel/reportes/paquetes');
  });

  it('la semana va por su lunes y el mes sin el día', () => {
    expect(hrefReporte('clases', { tipo: 'semana', dia: HOY })).toBe('/panel/reportes/clases?semana=2027-03-08');
    expect(hrefReporte('paquetes', { tipo: 'mes', dia: '2027-02-17' })).toBe('/panel/reportes/paquetes?mes=2027-02');
    expect(hrefReporte('clases', { tipo: 'fechas', desde: '2027-02-15', hasta: '2027-03-05' })).toBe('/panel/reportes/clases?desde=2027-02-15&hasta=2027-03-05');
  });

  it('lo que arma, `leerPeriodo` lo entiende igual', () => {
    const todas: Seleccion[] = [{ tipo: 'semana', dia: '2027-03-03' }, { tipo: 'mes', dia: '2027-01-31' }, { tipo: 'fechas', desde: '2027-02-15', hasta: '2027-03-20' }];
    for (const s of todas) {
      const sp = Object.fromEntries(new URL(hrefReporte('clases', s), 'http://x').searchParams);
      expect(leerPeriodo(sp, HOY)).toEqual(de(s));
    }
  });
});

it('sirve en el navegador: ni la dirección, ni los textos, ni las cuentas del periodo traen la base o zod', () => {
  for (const f of ['src/lib/panel/reportes/direccion.ts', 'src/lib/panel/reportes/textos.ts', 'src/lib/reportes/periodo-fechas.ts']) {
    const deDonde = [...readFileSync(join(process.cwd(), f), 'utf8').matchAll(/^import (type )?[^;]*?from '([^']+)'/gm)].filter((m) => !m[1]).map((m) => m[2]);
    expect(deDonde.length, f).toBeGreaterThan(0);
    for (const x of deDonde) expect(['@/lib/booking/time', '@/lib/fechas-es', '@/lib/text', '@/lib/reportes/periodo-fechas'], `${f}: ${x}`).toContain(x);
  }
});
