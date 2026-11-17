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
});
