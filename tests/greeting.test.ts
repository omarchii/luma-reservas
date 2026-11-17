import { describe, expect, it } from 'vitest';
import { greetingFor } from '@/lib/greeting';

// Cancún es UTC-5 todo el año.
const at = (h: number, m = 0) => new Date(Date.UTC(2026, 10, 16, h + 5, m));

describe('greetingFor', () => {
  it('saluda según la hora de Cancún', () => {
    expect(greetingFor(at(8))).toBe('Buenos días');
    expect(greetingFor(at(14))).toBe('Buenas tardes');
    expect(greetingFor(at(21))).toBe('Buenas noches');
    expect(greetingFor(at(0, 30))).toBe('Buenos días');
  });

  it('respeta los límites de 12:00 y 19:00', () => {
    expect(greetingFor(at(11, 59))).toBe('Buenos días');
    expect(greetingFor(at(12))).toBe('Buenas tardes');
    expect(greetingFor(at(18, 59))).toBe('Buenas tardes');
    expect(greetingFor(at(19))).toBe('Buenas noches');
  });

  it('funciona igual en verano (sin horario de verano en Cancún)', () => {
    const july = (h: number) => new Date(Date.UTC(2026, 6, 15, h + 5));
    expect(greetingFor(july(8))).toBe('Buenos días');
    expect(greetingFor(july(14))).toBe('Buenas tardes');
    expect(greetingFor(july(21))).toBe('Buenas noches');
  });
});
