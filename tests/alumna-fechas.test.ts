import { describe, expect, it } from 'vitest';
import { birthdayLabel, weekdayDateLabel } from '@/lib/alumna/fechas';

describe('fechas en palabras', () => {
  it('el cumpleaños va con día y mes (spec, lectura 2)', () => {
    expect(birthdayLabel('1995-03-14')).toBe('14 de marzo');
    expect(birthdayLabel('2000-12-01')).toBe('1 de diciembre');
  });

  it('el día de la semana con su fecha', () => {
    expect(weekdayDateLabel('2026-12-08')).toBe('martes 8 de diciembre');
    expect(weekdayDateLabel('2026-12-06')).toBe('domingo 6 de diciembre');
  });
});
