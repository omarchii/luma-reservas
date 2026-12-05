import { describe, expect, it } from 'vitest';
import type { Meta, Tomada } from '@/lib/alumna/camino';
import { desdeTexto, filaDia, giroMeta, porMes, selloFecha, sellosVista, ultimosMeses } from '@/lib/alumna/camino-vista';

const HOY = '2026-11-30';
const t = (date: string): Tomada => ({ bookingId: date, date, time: '19:00', coachId: 'mt', coachName: 'Mary Tere López', reformer: 3, reformerLabel: '' });
const meta = (n: number, tomadas: number, clase: Meta['clase'] = null): Meta => ({ n, lograda: tomadas >= n, faltan: Math.max(0, n - tomadas), clase });

describe('Tu camino: vista', () => {
  it('la fecha del sello lleva el año solo si no es este', () => {
    expect(selloFecha('2026-08-20', HOY)).toBe('20 ago');
    expect(selloFecha('2025-08-20', HOY)).toBe('20 ago 2025');
  });

  it('desde cuándo', () => {
    expect(desdeTexto(0, null, HOY)).toBeNull();
    expect(desdeTexto(1, '2026-11-28', HOY)).toBe('Tu primera clase fue el sábado 28 de noviembre.');
    expect(desdeTexto(27, '2026-08-20', HOY)).toBe('Desde el 20 de agosto.');
    expect(desdeTexto(112, '2025-08-20', HOY)).toBe('Desde el 20 de agosto de 2025.');
  });

  it('los seis sellos: el más reciente en tierra, el que sigue con lo que falta, los demás punteados', () => {
    const metas = [
      meta(1, 27, { date: '2026-08-20', coachId: 'mt', coachName: 'Mary Tere López' }),
      meta(10, 27, { date: '2026-09-26', coachId: 'va', coachName: 'Valeria Ruiz' }),
      meta(25, 27, { date: '2026-11-21', coachId: 'mt', coachName: 'Mary Tere López' }),
      meta(50, 27),
      meta(75, 27),
      meta(100, 27),
    ];
    const v = sellosVista(metas, HOY, { mt: 'Mary Tere', va: 'Valeria' });
    expect(v.map((s) => s.estado)).toEqual(['on', 'on', 'rec', 'sig', 'no', 'no']);
    expect(v[2]).toMatchObject({ fuerte: '21 nov', suave: 'con Mary Tere', giro: -4 });
    expect(v[3]).toMatchObject({ fuerte: 'Faltan 23', suave: 'el que sigue', giro: 0 });
    expect(v[4]).toMatchObject({ fuerte: null, suave: '75 clases' });
    expect(sellosVista([meta(1, 0)], HOY, {})[0]).toMatchObject({ estado: 'sig', fuerte: 'Falta 1' });
  });

  it('por mes, de la más nueva a la más vieja; el año solo si no es este', () => {
    const g = porMes([t('2026-11-28'), t('2026-11-25'), t('2026-10-28'), t('2025-12-03')], HOY);
    expect(g.map((m) => [m.titulo, m.clases.length])).toEqual([
      ['Noviembre', 2],
      ['Octubre', 1],
      ['Diciembre 2025', 1],
    ]);
    expect(filaDia('2026-11-28')).toEqual({ dia: 28, semana: 'sáb' });
  });

  it('mes a mes: los últimos seis, con su nombre corto', () => {
    const m = ['2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11'].map((month, i) => ({ month, n: i }));
    expect(ultimosMeses(m)).toEqual([
      { label: 'JUN', n: 1 },
      { label: 'JUL', n: 2 },
      { label: 'AGO', n: 3 },
      { label: 'SEP', n: 4 },
      { label: 'OCT', n: 5 },
      { label: 'NOV', n: 6 },
    ]);
  });

  it('el sello grande de la meta lograda gira como el suyo en Tu camino, con las metas del estudio', () => {
    const metas = [1, 10, 25, 50, 75, 100];
    expect(metas.map((n) => giroMeta(n, metas))).toEqual([-8, 6, -4, 9, -6, 5]);
    expect(giroMeta(30, metas)).toBe(0);
    // Si el estudio cambia sus metas, gira como el sello de esa posición.
    expect(giroMeta(20, [1, 5, 20, 40])).toBe(-4);
    expect(giroMeta(5, [1, 5, 20, 40])).toBe(6);
  });
});
