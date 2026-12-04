import { describe, expect, it } from 'vitest';
import { semanas } from '@/components/alumna/horario/semanas';
import type { DayView } from '@/lib/alumna/horario';

const dia = (date: string) => ({ date, classes: [] }) as unknown as DayView;

describe('la semana por páginas (lectura 29)', () => {
  it('hoy es lunes 30 y se abre 7 días: esta semana y la que sigue', () => {
    const s = semanas({ today: '2026-11-30', hasta: '2026-12-07', days: ['2026-11-30', '2026-12-01', '2026-12-05', '2026-12-07'].map(dia) });
    expect(s.map((x) => [x.nombre, x.titulo, x.rango, x.falta])).toEqual([
      ['Esta semana', 'Semana del 30 al 5', '30 nov – 5 dic', false],
      ['La semana que sigue', 'Semana del 7 al 12', '7 – 12 dic', true],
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

  it('a media semana: los días que ya pasaron, apagados', () => {
    const [s] = semanas({ today: '2026-12-02', hasta: '2026-12-09', days: [dia('2026-12-02')] });
    expect(s.cols.slice(0, 3).map((c) => c.fuera)).toEqual([true, true, false]);
    // Los de antes de hoy «ya pasaron»; los de después de `hasta` «aún no abren».
    expect(s.cols.map((c) => c.antes)).toEqual([true, true, false, false, false, false]);
  });

  it('con una clase en domingo, la semana trae domingo', () => {
    const s = semanas({ today: '2026-11-30', hasta: '2026-12-07', days: [dia('2026-12-06')] });
    expect(s[0].cols).toHaveLength(7);
    expect(s[0].cols[6].tag).toBe('DOM');
  });

  it('en domingo (sin clases ese día), empieza en la semana que sigue', () => {
    const s = semanas({ today: '2026-12-06', hasta: '2026-12-13', days: ['2026-12-07', '2026-12-12'].map(dia) });
    expect(s.map((x) => x.titulo)).toEqual(['Semana del 7 al 12']);
    expect(s[0]).toMatchObject({ nombre: 'Esta semana', falta: false });
  });

  it('en sábado sin clases ese día, la primera página es «La semana que sigue» (por fecha, no por lugar)', () => {
    const s = semanas({ today: '2026-12-05', hasta: '2026-12-19', days: ['2026-12-07', '2026-12-14'].map(dia) });
    expect(s.map((x) => [x.nombre, x.titulo])).toEqual([
      ['La semana que sigue', 'Semana del 7 al 12'],
      ['En dos semanas', 'Semana del 14 al 19'],
    ]);
  });

  it('en domingo, con clases en domingo, la semana de mañana ya es «La semana que sigue»', () => {
    const s = semanas({ today: '2026-12-06', hasta: '2026-12-13', days: ['2026-12-07', '2026-12-13'].map(dia) });
    expect(s.map((x) => [x.nombre, x.titulo])).toEqual([['La semana que sigue', 'Semana del 7 al 13']]);
  });

  it('sin clases, ninguna', () => {
    expect(semanas({ today: '2026-11-30', hasta: '2026-12-07', days: [] })).toEqual([]);
  });

  it('con 14 días, tres páginas', () => {
    expect(semanas({ today: '2026-11-30', hasta: '2026-12-14', days: [dia('2026-11-30')] }).map((x) => x.nombre)).toEqual(['Esta semana', 'La semana que sigue', 'En dos semanas']);
  });

  it('cruzando el año, «Diciembre y enero» y luego «Enero 2027»', () => {
    const s = semanas({ today: '2026-12-28', hasta: '2027-01-04', days: ['2026-12-28', '2027-01-04'].map(dia) });
    expect(s.map((x) => x.eyebrow)).toEqual(['Diciembre y enero', 'Enero 2027']);
  });
});
