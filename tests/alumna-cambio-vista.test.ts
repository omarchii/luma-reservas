import { describe, expect, it } from 'vitest';
import { deAhoraTexto, diaCorto, yaEsTexto } from '@/lib/alumna/cambio-vista';

// Lunes 30 de noviembre de 2026; el miércoles 2 de diciembre es la clase que deja.
const HOY = '2026-11-30';

describe('cambiar a otra clase: textos', () => {
  it('el día corto y la clase de ahora', () => {
    expect(diaCorto('2026-12-02')).toBe('mié 2');
    expect(deAhoraTexto({ date: '2026-12-02', time: '19:00' })).toBe('mié 2 · 7:00 PM');
  });

  it('«Tu clase ya es…» con hoy, mañana o el día', () => {
    expect(yaEsTexto({ date: '2026-12-03', time: '18:00' }, HOY)).toBe('Tu clase ya es el jueves 3 a las 6:00 PM');
    expect(yaEsTexto({ date: HOY, time: '19:00' }, HOY)).toBe('Tu clase ya es hoy a las 7:00 PM');
    expect(yaEsTexto({ date: '2026-12-01', time: '08:00' }, HOY)).toBe('Tu clase ya es mañana a las 8:00 AM');
  });

  it('«a la 1:00», en la mañana y en la tarde', () => {
    expect(yaEsTexto({ date: HOY, time: '13:00' }, HOY)).toBe('Tu clase ya es hoy a la 1:00 PM');
    expect(yaEsTexto({ date: '2026-12-01', time: '01:30' }, HOY)).toBe('Tu clase ya es mañana a la 1:30 AM');
    expect(yaEsTexto({ date: HOY, time: '12:00' }, HOY)).toBe('Tu clase ya es hoy a las 12:00 PM');
  });
});
