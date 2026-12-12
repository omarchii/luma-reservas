import { turnoDe, type Turno } from '@/lib/booking/turno';
import type { ClaseEquipo } from '@/lib/equipo/dia';
import { cerradoDesde, cierreVigente } from '@/lib/panel/clases/dia';

/**
 * Lo que está cerrado hoy, como lo dice el Inicio (ELECCIONES-P9, 2B, «La regla, para programar»): el día entero o un turno, y
 * si se cerró el día con una clase que ya había empezado y se quedó, la hora desde la que quedó cerrado (`desde`, «Hoy quedó
 * cerrado desde las 9:00 AM.», como Clases). Pura: la usan la lectura (hoy.ts) y el muestrario. El navegador solo lee su tipo.
 */
export type Cierre = { parte: 'dia' | Turno; desde: string | null };

type DelDia = Pick<ClaseEquipo, 'time' | 'startsAt' | 'durationMinutes' | 'status' | 'cancelada'>;

/**
 * `todas`: todas las clases del día, en orden (también las de otras coaches, que no llegan al navegador). `suyas`: las que ve
 * esta persona. Lo que sigue cerrado se mira con todas, con la misma regla de Clases (`cierreVigente`): la mañana y la tarde
 * cerradas cada una por su lado son el día. A quien no ve todas (la coach, regla 4) se le dice del día entero o del turno donde
 * da clase; el cierre del otro turno no le cambia nada.
 */
export function cierreDeHoy(todas: readonly DelDia[], suyas: readonly Pick<ClaseEquipo, 'time'>[], ahora: Date): Cierre | null {
  const parte = cierreVigente(todas, ahora);
  if (!parte) return null;
  if (parte === 'dia') return { parte, desde: cerradoDesde(todas) };
  return suyas.some((c) => turnoDe(c.time) === parte) ? { parte, desde: null } : null;
}
