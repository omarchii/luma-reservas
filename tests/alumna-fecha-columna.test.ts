import { describe, expect, it } from 'vitest';
import { fechaCorta } from '@/components/alumna/horario/fecha-columna';
import { dayParts } from '@/lib/alumna/horario';

// 4c, quinta página, grupo 21 (`h-fec-*`): en la columna de computadora, si la fecha completa no cabe en un renglón, el
// día va corto. Hoy no tiene forma corta: «Hoy · miércoles 16» ya es más corta que cualquier otra.
describe('la fecha corta de la columna', () => {
  it('el día en tres letras, con el día del mes y el mes completos', () => {
    expect(fechaCorta(dayParts('2026-12-16', '2026-12-12'))).toBe('Mié 16 de diciembre');
    expect(fechaCorta(dayParts('2026-12-19', '2026-12-12'))).toBe('Sáb 19 de diciembre');
    expect(fechaCorta(dayParts('2026-12-03', '2026-11-30'))).toBe('Jue 3 de diciembre');
  });
  it('hoy, ninguna', () => {
    expect(fechaCorta(dayParts('2026-12-12', '2026-12-12'))).toBeNull();
  });
});
