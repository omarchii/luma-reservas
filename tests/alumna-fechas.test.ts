import { describe, expect, it } from 'vitest';
import { birthdayLabel } from '@/lib/alumna/fechas';

describe('fechas en palabras', () => {
  it('el cumpleaños va con día y mes (spec, lectura 2)', () => {
    expect(birthdayLabel('1995-03-14')).toBe('14 de marzo');
    expect(birthdayLabel('2000-12-01')).toBe('1 de diciembre');
  });
});
