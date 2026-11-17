import { describe, expect, it } from 'vitest';
import { formatWhen } from '@/lib/dates';

// Cancún no cambia de horario: siempre UTC-5.
const now = new Date('2026-11-17T20:00:00Z'); // 15:00 en Cancún

describe('formatWhen', () => {
  it('hoy, ayer y otros días, en hora de Cancún', () => {
    expect(formatWhen(new Date('2026-11-17T15:42:00Z'), now)).toBe('hoy, 10:42');
    expect(formatWhen(new Date('2026-11-16T23:05:00Z'), now)).toBe('ayer, 18:05');
    expect(formatWhen(new Date('2026-11-12T15:42:00Z'), now)).toBe('12 nov, 10:42');
    expect(formatWhen(new Date('2025-11-12T15:42:00Z'), now)).toBe('12 nov 2025, 10:42');
  });
  it('a medianoche de Cancún, no de Londres', () => {
    // 04:30 UTC del 17 = 23:30 del 16 en Cancún
    expect(formatWhen(new Date('2026-11-17T04:30:00Z'), now)).toBe('ayer, 23:30');
  });
});
