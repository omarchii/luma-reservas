import { CalendarX, CirclePause, Clock, Sparkle, Ticket, type LucideIcon } from 'lucide-react';
import type { Sena } from '@/lib/equipo/senas';

/*
 * La seña de una alumna como se ve en el panel: ícono y palabra, sin color de fondo. La misma en la lista (tarea 6) y en la
 * cabecera de la ficha (tarea 7), como el dibujo (`marca2`, p2-linea.js:37 y p4-linea.js:31-34). Qué seña le toca lo decide
 * el servidor (`senaDe`, src/lib/equipo/senas.ts): aquí solo se escribe.
 */

/** Los íconos del dibujo (`libre-base.js:7-31`): el boleto, el reloj, el calendario tachado, la pausa y la chispa. */
export type IconoDeSena = 'boleto' | 'reloj' | 'sinVenir' | 'pausa' | 'chispa';
/** Los mismos en lucide (de línea, nunca rellenos): la lista y la ficha los pintan de aquí. */
export const ICONO_DE_SENA: Record<IconoDeSena, LucideIcon> = { boleto: Ticket, reloj: Clock, sinVenir: CalendarX, pausa: CirclePause, chispa: Sparkle };

export type SenaDeAlumna = { tipo: Sena['tipo']; icono: IconoDeSena; texto: string };

/** Los textos del dibujo; «Vence mañana» como la app de la alumna (`src/lib/alumna/mis-clases-textos.ts:302`). */
export function senaDeAlumna(s: Sena | null): SenaDeAlumna | null {
  if (!s) return null;
  switch (s.tipo) {
    case 'solo_muestra':
      return { tipo: s.tipo, icono: 'boleto', texto: 'Solo su muestra' };
    case 'sin_clases':
      return { tipo: s.tipo, icono: 'boleto', texto: 'Sin clases' };
    case 'vence':
      return { tipo: s.tipo, icono: 'reloj', texto: s.dias <= 0 ? 'Vence hoy' : s.dias === 1 ? 'Vence mañana' : `Vence en ${s.dias} días` };
    case 'sin_venir':
      return { tipo: s.tipo, icono: 'sinVenir', texto: `Sin venir ${s.dias} ${s.dias === 1 ? 'día' : 'días'}` };
    case 'en_pausa':
      return { tipo: s.tipo, icono: 'pausa', texto: 'En pausa' };
    case 'nueva':
      return { tipo: s.tipo, icono: 'chispa', texto: 'Nueva' };
  }
}
