import { describe, expect, it } from 'vitest';
import { esTopeDelDia } from '@/lib/alumna/auth-messages';
import { errorDeTope } from '@/lib/alumna/codigos-tope';

/* El texto del tope del día (acceso, página 4, grupo 3; `1798122886-9e0f`). El día del cupo cambia a las 7 PM de Cancún. */
describe('lo que dice cada tope de códigos', () => {
  const SIETE = new Date('2026-11-24T00:00:00Z');
  const dia = (now: string, hasta = SIETE) => errorDeTope({ cual: 'dia', hasta }, new Date(now));

  it('el del día dice la hora; pasadas las 7, «mañana»; pasada la medianoche, otra vez hoy', () => {
    const hoy = 'Ya te mandamos varios códigos hoy. Pide otro después de las 7:00 PM.';
    const manana = 'Ya te mandamos varios códigos hoy. Pide otro mañana, después de las 7:00 PM.';
    const otra = new Date('2026-11-25T00:00:00Z');
    expect(dia('2026-11-23T20:00:00Z')).toEqual({ code: 'CODIGOS_DEL_DIA', message: hoy });
    expect(dia('2026-11-23T23:59:59Z').message).toBe(hoy);
    expect(dia('2026-11-24T00:00:00Z', otra).message).toBe(manana);
    expect(dia('2026-11-24T04:59:59Z', otra).message).toBe(manana);
    expect(dia('2026-11-24T05:00:00Z', otra).message).toBe(hoy);
    expect(esTopeDelDia(hoy) && esTopeDelDia(manana)).toBe(true);
  });

  it('el de 15 minutos no cambia', () => {
    const e = errorDeTope({ cual: '15min' });
    expect(e.code).toBe('DEMASIADOS_CODIGOS');
    expect(esTopeDelDia('Ya te mandamos varios códigos. Espera unos minutos y pide otro.')).toBe(false);
  });
});
