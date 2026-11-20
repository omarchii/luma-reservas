import { describe, expect, it } from 'vitest';
import { groupByDay, timeLabel } from '@/lib/notifications/group';

// Cancún no cambia de horario: siempre UTC-5.
const now = new Date('2026-11-17T20:00:00Z'); // 15:00 del martes 17 en Cancún

describe('groupByDay', () => {
  it('agrupa por día de Cancún en el orden en que llegan', () => {
    const items = [
      { id: 'a', createdAt: new Date('2026-11-17T19:00:00Z') },
      { id: 'b', createdAt: new Date('2026-11-17T05:05:00Z') }, // 00:05 del 17
      { id: 'c', createdAt: new Date('2026-11-17T04:55:00Z') }, // 23:55 del 16
      { id: 'd', createdAt: new Date('2026-11-12T15:00:00Z') },
    ];
    const days = groupByDay(items, now);
    expect(days.map((d) => d.label)).toEqual(['Hoy', 'Ayer', 'jueves 12 de noviembre']);
    expect(days.map((d) => d.items.map((i) => i.id))).toEqual([['a', 'b'], ['c'], ['d']]);
  });
  it('sin avisos, sin días', () => {
    expect(groupByDay([], now)).toEqual([]);
  });
});

describe('timeLabel', () => {
  it('la hora en Cancún, de 24 horas', () => {
    expect(timeLabel(new Date('2026-11-17T15:42:00Z'))).toBe('10:42');
    expect(timeLabel(new Date('2026-11-17T05:05:00Z'))).toBe('00:05');
  });
});
