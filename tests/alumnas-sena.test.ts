import { CalendarX, CirclePause, Clock, Sparkle, Ticket } from 'lucide-react';
import { describe, expect, it } from 'vitest';
import type { Sena } from '@/lib/equipo/senas';
import { ICONO_DE_SENA, senaDeAlumna } from '@/lib/panel/alumnas/sena';

describe('la seña de una alumna (la misma en la lista y en la ficha)', () => {
  it('sin seña, nada', () => {
    expect(senaDeAlumna(null)).toBeNull();
  });
  it('cada una con su ícono y su palabra (`marca2`, p4-linea.js:31-34)', () => {
    const casos: [Sena, string, string][] = [
      [{ tipo: 'solo_muestra' }, 'boleto', 'Solo su muestra'],
      [{ tipo: 'sin_clases' }, 'boleto', 'Sin clases'],
      [{ tipo: 'vence', dias: 0 }, 'reloj', 'Vence hoy'],
      [{ tipo: 'vence', dias: 1 }, 'reloj', 'Vence mañana'],
      [{ tipo: 'vence', dias: 3 }, 'reloj', 'Vence en 3 días'],
      [{ tipo: 'sin_venir', dias: 34 }, 'sinVenir', 'Sin venir 34 días'],
      [{ tipo: 'en_pausa' }, 'pausa', 'En pausa'],
      [{ tipo: 'nueva' }, 'chispa', 'Nueva'],
    ];
    for (const [s, icono, texto] of casos) expect(senaDeAlumna(s)).toEqual({ tipo: s.tipo, icono, texto });
  });
  it('los íconos del dibujo en lucide (`libre-base.js:7-31`)', () => {
    expect(ICONO_DE_SENA).toEqual({ boleto: Ticket, reloj: Clock, sinVenir: CalendarX, pausa: CirclePause, chispa: Sparkle });
  });
});
