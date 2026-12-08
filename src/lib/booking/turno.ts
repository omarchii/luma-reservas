/**
 * Mañana y tarde: el día se parte a las 14:00 (decisión 2 del plan de la 2b). Lo usan el horario de siempre (cada versión
 * es de un turno), el horario de la alumna, cerrar o volver a abrir la mañana o la tarde y la semana del equipo.
 */
export const TURNOS = ['manana', 'tarde'] as const;
export type Turno = (typeof TURNOS)[number];

/** El turno de una hora de Cancún «HH:MM»: antes de las 14:00, la mañana. */
// El SQL de la 0023 hace este corte comparando el texto 'HH:MM' con '14:00', igual gracias a `schedule_slot_time_check`: si uno cambia, el otro no se mueve solo.
export function turnoDe(time: string): Turno {
  return Number(time.slice(0, 2)) < 14 ? 'manana' : 'tarde';
}

/**
 * El `desde` de las versiones del horario que ya existían antes de que tuviera fechas (migración 0023) y de las que carga
 * `seedBooking`: vale «desde siempre».
 */
export const DESDE_SIEMPRE = '2000-01-01';
