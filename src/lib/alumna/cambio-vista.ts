import { addDays, laHora, timeLabel, weekdayOf } from '@/lib/booking/time';
import { DIAS } from './fechas';

/*
 * Cambiar a otra clase (H10): los textos que nombran la clase que deja. Puro: lo usa el navegador.
 * Los días salen de `fechas.ts` (un solo lugar para los nombres de días). «Se llenó» y «falló» son
 * `cambioLlenaTexto` y `cambioErrorTexto` de `mis-clases-textos.ts` (tarea 24): no se repiten aquí.
 */

const numero = (date: string) => Number(date.slice(8));

/** "2026-12-02" → "mié 2". */
export function diaCorto(date: string): string {
  return `${DIAS[weekdayOf(date)].slice(0, 3)} ${numero(date)}`;
}

/** "2026-12-02" → "miércoles 2". */
const diaLargo = (date: string) => `${DIAS[weekdayOf(date)]} ${numero(date)}`;

/** La clase que deja: «mié 2 · 7:00 PM». */
export function deAhoraTexto(c: { date: string; time: string }): string {
  return `${diaCorto(c.date)} · ${timeLabel(c.time)}`;
}

/** Bajo «Me quedo con el 5»: «Tu clase ya es el jueves 3 a las 6:00 PM» («a la 1:00 PM»). `today` viene del servidor. */
export function yaEsTexto(c: { date: string; time: string }, today: string): string {
  const cuando = c.date === today ? 'hoy' : c.date === addDays(today, 1) ? 'mañana' : `el ${diaLargo(c.date)}`;
  return `Tu clase ya es ${cuando} a ${laHora(c.time)}`;
}
