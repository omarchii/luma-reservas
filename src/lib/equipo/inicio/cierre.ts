import { turnoDe, type Turno } from '@/lib/booking/turno';
import type { ClaseEquipo } from '@/lib/equipo/dia';
import { cierreVigente } from '@/lib/panel/clases/dia';

/**
 * Lo que está cerrado hoy, como lo dice el Inicio (ELECCIONES-P9, 2B, «La regla, para programar», reglas 1 a 8): el día entero
 * o un turno, y si se cerró el día con una clase que ya había empezado y se quedó, la hora desde la que quedó cerrado (`desde`,
 * «Hoy quedó cerrado desde las 9:00 AM.», como Clases). Pura: la usan la lectura (hoy.ts) y el muestrario. El navegador solo
 * lee su tipo.
 */
export type Cierre = { parte: 'dia' | Turno; desde: string | null };

type DelDia = Pick<ClaseEquipo, 'time' | 'startsAt' | 'durationMinutes' | 'status' | 'cancelada'>;
type Suya = Pick<ClaseEquipo, 'time' | 'status' | 'cancelada'>;

const DE_CIERRE = new Set(['dia', 'manana', 'tarde']);
const esDeCierre = (c: Pick<ClaseEquipo, 'cancelada'>) => c.cancelada !== null && DE_CIERRE.has(c.cancelada.origen);

/**
 * El día cerrado con una clase en pie (la que ya había empezado y se quedó): la hora de la primera que ya no va **después de
 * la última en pie** (regla 7: 9:00 AM si quedó la de las 8:00 AM; 7:00 PM si quedó la de las 6:00 PM, con la mañana cerrada
 * antes o cerrada con la de las 8:00 en pie: grupo I, aprobado el 2026-12-12, versión `1797124780-78a9`). `null` si no quedó
 * ninguna en pie antes de una cerrada. Las clases, en orden.
 * Clases dice todavía «Hoy está cerrado.» cuando antes de la primera en pie hay una cerrada (`cerradoDesde`): el 2B pide esto
 * solo para el Inicio (ELECCIONES-P9, «Lo que elegí fuera de lo pedido», 1).
 */
export function desdeLaQueQuedo(clases: readonly Pick<ClaseEquipo, 'time' | 'status' | 'cancelada'>[]): string | null {
  const ultima = ultimaEnPie(clases);
  return ultima < 0 ? null : (clases.slice(ultima + 1).find(esDeCierre)?.time ?? null);
}

/** El lugar de la última clase en pie del día (-1 si no hay). Las clases, en orden. */
export function ultimaEnPie(clases: readonly Pick<ClaseEquipo, 'status'>[]): number {
  for (let i = clases.length - 1; i >= 0; i--) if (clases[i].status === 'programada') return i;
  return -1;
}

/**
 * `todas`: todas las clases del día, en orden (también las de otras coaches, que no llegan al navegador). `suyas`: las que ve
 * esta persona. Lo que sigue cerrado se mira con todas, con la misma regla de Clases (`cierreVigente`): la mañana y la tarde
 * cerradas cada una por su lado son el día (regla 7). A quien no ve todas (la coach, regla 4) se le dice del día entero o del
 * turno donde da clase; el cierre del otro turno no le cambia nada. Con el día cerrado desde una hora, a la coach que se quedó
 * sin clases (regla 8): si las suyas iban después de la que quedó, desde qué hora (grupo G, la a)); si eran de un turno que se
 * cerró antes, su turno («La mañana está cerrada.», grupo H con la de las 6:00 PM). Lo mismo si le quedó una en pie y las suyas
 * cerradas van antes de la última en pie (grupo I, la coach de la mañana con la de las 8:00: «La mañana está cerrada.»).
 */
export function cierreDeHoy(todas: readonly DelDia[], suyas: readonly Suya[], ahora: Date): Cierre | null {
  const parte = cierreVigente(todas, ahora);
  if (!parte) return null;
  if (parte !== 'dia') return suyas.some((c) => turnoDe(c.time) === parte) ? { parte, desde: null } : null;
  const desde = desdeLaQueQuedo(todas);
  // Solo si las suyas que no van se cerraron con un cierre (de turno o de día): canceladas una por una no son un turno cerrado
  // (regla 3). Las cerradas, antes de la última en pie (que es antes de `desde`).
  const cerradas = suyas.filter((c) => c.status !== 'programada');
  const ultima = todas[ultimaEnPie(todas)]?.time;
  if (desde && ultima && cerradas.length > 0 && cerradas.every(esDeCierre) && cerradas.every((c) => c.time < ultima)) {
    const turnos = new Set(cerradas.map((c) => turnoDe(c.time)));
    if (turnos.size === 1) return { parte: [...turnos][0], desde: null };
  }
  return { parte, desde };
}
