import { describe, expect, it } from 'vitest';
import { groupActivity } from '@/lib/activity';

const at = (iso: string) => new Date(iso);

describe('groupActivity', () => {
  it('agrupa por día (Cancún) y junta renglones iguales seguidos', () => {
    const g = groupActivity([
      { id: '1', summary: 'Cambió el teléfono del estudio', actorName: 'Ximena', createdAt: at('2026-11-19T22:10:00Z') },
      { id: '2', summary: 'Cambió el teléfono del estudio', actorName: 'Ximena', createdAt: at('2026-11-19T22:05:00Z') },
      { id: '3', summary: 'Cambió el orden del equipo', actorName: 'Ximena', createdAt: at('2026-11-19T21:00:00Z') },
      { id: '4', summary: 'La página quedó publicada', actorName: null, createdAt: at('2026-11-18T15:00:00Z') },
    ], at('2026-11-19T23:00:00Z'));
    expect(g.map((d) => d.label)).toEqual(['Hoy', 'Ayer']);
    expect(g[0].items.map((i) => [i.summary, i.times])).toEqual([['Cambió el teléfono del estudio', 2], ['Cambió el orden del equipo', 1]]);
    expect(g[1].items[0].actorName).toBe('LÜMA');
  });
  it('no junta lo igual si lo hizo otra persona', () => {
    const g = groupActivity([
      { id: '1', summary: 'Cambió el teléfono del estudio', actorName: 'Ximena', createdAt: at('2026-11-19T22:10:00Z') },
      { id: '2', summary: 'Cambió el teléfono del estudio', actorName: 'Gaby', createdAt: at('2026-11-19T22:05:00Z') },
    ], at('2026-11-19T23:00:00Z'));
    expect(g[0].items.map((i) => [i.actorName, i.times])).toEqual([['Ximena', 1], ['Gaby', 1]]);
  });
  it('no junta lo igual si hay otro renglón en medio', () => {
    const g = groupActivity([
      { id: '1', summary: 'Cambió el teléfono del estudio', actorName: 'Ximena', createdAt: at('2026-11-19T22:10:00Z') },
      { id: '2', summary: 'Cambió el orden del equipo', actorName: 'Ximena', createdAt: at('2026-11-19T22:05:00Z') },
      { id: '3', summary: 'Cambió el teléfono del estudio', actorName: 'Ximena', createdAt: at('2026-11-19T22:00:00Z') },
    ], at('2026-11-19T23:00:00Z'));
    expect(g[0].items.map((i) => i.times)).toEqual([1, 1, 1]);
  });
  it('quita lo técnico de "Ver como"', () => {
    const row = (id: string, summary: string) => ({ id, summary, actorName: 'Ximena', createdAt: at('2026-11-19T20:00:00Z') });
    const g = groupActivity([
      row('1', 'Empezó a ver el sistema como Gaby'),
      row('2', 'Dejó de ver el sistema como Gaby'),
      row('4', 'Empezó a ver el panel como Gaby'),
      row('5', 'Dejó de ver el panel como Gaby'),
      row('3', 'Volvió a su cuenta (el modo Ver como ya había terminado)'),
    ], at('2026-11-19T21:00:00Z'));
    expect(g).toEqual([]);
  });
});
