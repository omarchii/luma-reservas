import { describe, expect, it } from 'vitest';
import type { PackageView } from '@/lib/booking/decide';
import { creditFor } from '@/lib/alumna/clase';
import { finDePausa } from '@/lib/alumna/pausa';
import { saldoCardTexto, tuPaquete, tuPaqueteVista } from '@/lib/alumna/tu-paquete';

// Dos solicitudes aceptadas por separado, una pegada a la otra: para la alumna es una sola pausa (revisión de la tarea 27, R1).
const pegadas = [
  { from: '2026-12-08', to: '2026-12-10' },
  { from: '2026-12-11', to: '2026-12-15' },
];
const pkg: PackageView = { id: 'p1', classes: 8, balance: 5, startsOn: '2026-12-01', expiresOn: '2027-01-08', pauses: pegadas, followsId: null, validityDays: 38 };

describe('dos pausas pegadas', () => {
  it('finDePausa encadena la que empieza el día siguiente, y no la que deja un día libre', () => {
    expect(finDePausa(pegadas, '2026-12-10')).toBe('2026-12-15');
    expect(finDePausa(pegadas, '2026-12-15')).toBe('2026-12-15');
    expect(finDePausa([{ from: '2026-12-08', to: '2026-12-10' }, { from: '2026-12-12', to: '2026-12-15' }], '2026-12-10')).toBe('2026-12-10');
    expect(finDePausa([...pegadas, { from: '2026-12-16', to: '2026-12-18' }], '2026-12-10')).toBe('2026-12-18');
  });

  it('el boleto dice que sigue al terminar la segunda', () => {
    const v = tuPaqueteVista(tuPaquete([pkg], new Map(), '2026-12-09', { venceAvisoDias: 5 }), '2026-12-09');
    // Desde H3 la fecha va en el renglón del estado; la tarjeta del menú la sigue diciendo junto al copo.
    expect(v.estado?.texto).toBe('En pausa · sigue el 16 dic');
    expect(saldoCardTexto(v, false)).toMatchObject({ sub: 'Sigue el 16 dic', copo: true });
  });

  it('el botón apagado dice el mismo día, toque la clase la primera pausa o la segunda', () => {
    for (const dia of ['2026-12-09', '2026-12-11']) {
      expect(creditFor([pkg], dia, {}, { ilimitadoPorDia: 1 }, '2026-12-09')).toMatchObject({ reason: 'pausa', frase: 'Tu paquete está en pausa y sigue el miércoles 16. Quítala y reservas.' });
    }
  });
});
