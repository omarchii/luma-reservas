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

/**
 * Cuántas coaches distintas caben en un turno (crítica 1, F3; spec 2026-12-15 §6): cada hora con su coach, hasta cuatro.
 * Aquí y no en `equipo/horario.ts` porque la hoja del turno (cliente) también lo usa y ese archivo lee la base.
 */
export const MAX_COACHES_TURNO = 4;
/** Lo que dice la hoja al llegar al tope y el error del servidor si llega una quinta (dibujo F3·2). */
export const SON_CUATRO = 'Son cuatro, lo más que caben en un turno.';
