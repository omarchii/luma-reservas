import { describe, expect, it } from 'vitest';
import { dayLabel, formatWhen, lastSignInLabel, longDate } from '@/lib/dates';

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
  it('justo después de la medianoche de Cancún', () => {
    // 05:05 UTC del 17 = 00:05 del 17 en Cancún; 04:55 UTC = 23:55 del 16
    expect(formatWhen(new Date('2026-11-17T05:05:00Z'), now)).toBe('hoy, 00:05');
    expect(formatWhen(new Date('2026-11-17T04:55:00Z'), now)).toBe('ayer, 23:55');
  });
  it('al cambiar de año', () => {
    const newYear = new Date('2027-01-01T15:00:00Z'); // 1 ene 2027, 10:00 en Cancún
    expect(formatWhen(new Date('2027-01-01T05:30:00Z'), newYear)).toBe('hoy, 00:30');
    expect(formatWhen(new Date('2026-12-31T22:15:00Z'), newYear)).toBe('ayer, 17:15');
    expect(formatWhen(new Date('2026-12-30T22:15:00Z'), newYear)).toBe('30 dic 2026, 17:15');
  });
});

describe('dayLabel', () => {
  it('Hoy, Ayer y fecha larga', () => {
    expect(dayLabel(new Date('2026-11-17T15:42:00Z'), now)).toBe('Hoy');
    expect(dayLabel(new Date('2026-11-16T23:05:00Z'), now)).toBe('Ayer');
    expect(dayLabel(new Date('2026-11-12T15:42:00Z'), now)).toBe('jueves 12 de noviembre');
  });
  it('usa la medianoche de Cancún (UTC-5)', () => {
    expect(dayLabel(new Date('2026-11-17T04:30:00Z'), now)).toBe('Ayer'); // 23:30 del 16
    expect(dayLabel(new Date('2026-11-17T05:05:00Z'), now)).toBe('Hoy'); // 00:05 del 17
  });
});

describe('lastSignInLabel', () => {
  it('dice cuándo entró, en palabras y hora de Cancún', () => {
    expect(lastSignInLabel(null, now)).toBe('Todavía no entra');
    expect(lastSignInLabel(new Date('2026-11-17T19:58:00Z'), now)).toBe('Ahora');
    expect(lastSignInLabel(new Date('2026-11-17T15:42:00Z'), now)).toBe('Hoy, 10:42 a. m.');
    expect(lastSignInLabel(new Date('2026-11-17T05:05:00Z'), now)).toBe('Hoy, 12:05 a. m.');
    expect(lastSignInLabel(new Date('2026-11-17T00:12:00Z'), now)).toBe('Ayer, 7:12 p. m.');
    expect(lastSignInLabel(new Date('2026-11-14T15:00:00Z'), now)).toBe('Hace 3 días');
    expect(lastSignInLabel(new Date('2026-11-10T15:00:00Z'), now)).toBe('Hace 1 semana');
    expect(lastSignInLabel(new Date('2026-10-30T15:00:00Z'), now)).toBe('Hace 2 semanas');
    expect(lastSignInLabel(new Date('2026-09-12T15:00:00Z'), now)).toBe('12 de septiembre de 2026');
  });
  it('fecha larga', () => {
    expect(longDate(new Date('2026-11-12T15:00:00Z'))).toBe('12 de noviembre de 2026');
  });
});
