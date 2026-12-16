import { describe, expect, it } from 'vitest';
import { semanas } from '@/components/alumna/horario/semanas';
import type { DayView } from '@/lib/alumna/horario';

const dia = (date: string) => ({ date, classes: [] }) as unknown as DayView;

describe('la semana por páginas de 7 días desde hoy (decidido el 2026-12-04)', () => {
  it('hoy es lunes 30 y se abre 7 días: estos 7 y los 7 que siguen', () => {
    const s = semanas({ today: '2026-11-30', hasta: '2026-12-07', days: ['2026-11-30', '2026-12-01', '2026-12-05', '2026-12-07'].map(dia) });
    expect(s.map((x) => [x.nombre, x.titulo, x.rango, x.cols.some((c) => c.fuera)])).toEqual([
      ['Estos 7 días', 'Del 30 al 5', '30 nov – 5 dic', false],
      ['Los 7 que siguen', 'Del 7 al 12', '7 – 12 dic', true],
    ]);
    expect(s[0].eyebrow).toBe('Noviembre y diciembre');
    expect(s[1].eyebrow).toBe('Diciembre 2026');
    expect(s[1].cols.map((c) => [c.tag, c.day, c.fuera])).toEqual([
      ['LUN', 7, false],
      ['MAR', 8, true],
      ['MIÉ', 9, true],
      ['JUE', 10, true],
      ['VIE', 11, true],
      ['SÁB', 12, true],
    ]);
    expect(s[0].cols[0]).toMatchObject({ hoy: true, dia: { date: '2026-11-30' } });
  });

  it('a media semana, hoy es la primera columna y ningún día ya pasó', () => {
    const s = semanas({ today: '2026-12-02', hasta: '2026-12-09', days: [dia('2026-12-02')] });
    expect(s[0].cols.map((c) => [c.tag, c.day, c.hoy, c.fuera])).toEqual([
      ['MIÉ', 2, true, false],
      ['JUE', 3, false, false],
      ['VIE', 4, false, false],
      ['SÁB', 5, false, false],
      ['LUN', 7, false, false],
      ['MAR', 8, false, false],
    ]);
    expect(s[0]).toMatchObject({ titulo: 'Del 2 al 8' });
    expect(s[0].cols.some((c) => c.fuera)).toBe(false);
    // El 9 ya se abre; del 10 en adelante, apagados y con «Abre…» en su columna.
    expect(s[1].cols.map((c) => c.fuera)).toEqual([false, true, true, true, true, true]);
    expect(s[1].cols.some((c) => c.fuera)).toBe(true);
  });

  it('con una clase en domingo, las páginas traen domingo', () => {
    const s = semanas({ today: '2026-11-30', hasta: '2026-12-07', days: [dia('2026-12-06')] });
    expect(s[0].cols).toHaveLength(7);
    expect(s[0].cols[6].tag).toBe('DOM');
  });

  it('en domingo sin clases ese día: la primera página empieza el lunes y sigue siendo «Estos 7 días»', () => {
    const s = semanas({ today: '2026-12-06', hasta: '2026-12-13', days: ['2026-12-07', '2026-12-12'].map(dia) });
    expect(s.map((x) => [x.nombre, x.titulo, x.cols.some((c) => c.fuera)])).toEqual([['Estos 7 días', 'Del 7 al 12', false]]);
    expect(s[0].cols.some((c) => c.hoy)).toBe(false);
  });

  it('en sábado: el sábado de hoy es la primera columna', () => {
    const s = semanas({ today: '2026-12-05', hasta: '2026-12-12', days: ['2026-12-05', '2026-12-07'].map(dia) });
    expect(s.map((x) => [x.nombre, x.titulo])).toEqual([
      ['Estos 7 días', 'Del 5 al 11'],
      ['Los 7 que siguen', 'Del 12 al 18'],
    ]);
    expect(s[0].cols[0]).toMatchObject({ tag: 'SÁB', hoy: true });
  });

  it('sin clases, ninguna', () => {
    expect(semanas({ today: '2026-11-30', hasta: '2026-12-07', days: [] })).toEqual([]);
  });

  it('con 14 días, tres páginas', () => {
    expect(semanas({ today: '2026-11-30', hasta: '2026-12-14', days: [dia('2026-11-30')] }).map((x) => x.nombre)).toEqual(['Estos 7 días', 'Los 7 que siguen', 'Más adelante']);
  });

  it('cruzando el año, «Diciembre y enero» y luego «Enero 2027»', () => {
    const s = semanas({ today: '2026-12-28', hasta: '2027-01-04', days: ['2026-12-28', '2027-01-04'].map(dia) });
    expect(s.map((x) => x.eyebrow)).toEqual(['Diciembre y enero', 'Enero 2027']);
  });

  it('con un día abierto antes lejos, las páginas de en medio, sin ningún día que vea, no salen (plan de la 2b, tarea 3)', () => {
    const s = semanas({ today: '2026-11-30', hasta: '2026-12-07', abiertos: ['2026-12-31'], days: ['2026-11-30', '2026-12-31'].map(dia) });
    expect(s.map((x) => [x.nombre, x.cols[0].date, x.cols.some((c) => c.fuera)])).toEqual([
      ['Estos 7 días', '2026-11-30', false],
      ['Los 7 que siguen', '2026-12-07', true],
      ['Más adelante', '2026-12-28', true],
    ]);
    expect(s[2].cols.map((c) => [c.day, c.fuera])).toEqual([[28, true], [29, true], [30, true], [31, false], [1, true], [2, true]]);
  });
});
