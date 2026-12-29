import { timeLabel } from '@/lib/booking/time';
import { turnoDe } from '@/lib/booking/turno';
import { DIAS_TITULO } from '@/lib/fechas-es';

/*
 * La rejilla de día y hora, sin la pantalla: qué días y qué horas lleva, cuál abre y a dónde va el foco con las flechas.
 * Puro: se puede importar desde el navegador.
 */

/** Un disco. `dia`: 0 = lunes … 6 = domingo; `hora`: «18:00». Lleva sus dos números y su por ciento, null si no hay de qué dividir. */
export type Celda = { dia: number; hora: string; n: number; de: number; pct: number | null };
/** Los días y las horas que ocupa la rejilla, aunque alguna celda no exista. */
export type Marco = { dias: number[]; horas: string[] };
export type Lugar = Pick<Celda, 'dia' | 'hora'>;

export const claveDe = (c: Lugar) => `${c.dia} ${c.hora}`;

/** De lunes a sábado, y el domingo solo si hubo clases; las horas que haya, de la más temprana a la más tarde. */
export function marcoDe(celdas: readonly Lugar[]): Marco {
  return { dias: celdas.some((c) => c.dia === 6) ? [0, 1, 2, 3, 4, 5, 6] : [0, 1, 2, 3, 4, 5], horas: [...new Set(celdas.map((c) => c.hora))].sort() };
}

/** La primera hora de la tarde, si antes hay alguna de la mañana: ahí se separan los dos turnos. */
export const empiezaLaTarde = (horas: readonly string[]): string | null => horas.find((h, i) => i > 0 && turnoDe(h) === 'tarde' && turnoDe(horas[i - 1]) === 'manana') ?? null;

/** La más llena; si empatan, la que tuvo más lugares, y luego la primera de la semana. */
export function masLlena<T extends Celda>(celdas: readonly T[]): T | null {
  let m: T | null = null;
  const llena = (c: T) => (c.de === 0 ? -1 : c.n / c.de);
  for (const c of celdas) if (!m || llena(c) > llena(m) || (llena(c) === llena(m) && c.de > m.de)) m = c;
  return m;
}

/** «8 AM», o «8:30 AM» si no es en punto. */
export const horaCorta = (hora: string) => timeLabel(hora).replace(':00', '');
/** «Lunes, 7:00 PM». */
export const diaYHora = (c: Lugar) => `${DIAS_TITULO[c.dia]}, ${timeLabel(c.hora)}`;
/** Lo que dice cada disco: «Lunes, 7:00 PM: 100 por ciento, 10 de 10». */
export const diceCelda = (c: Celda) => `${diaYHora(c)}: ${c.pct === null ? '' : `${c.pct} por ciento, `}${c.n} de ${c.de}`;

/** A qué celda lleva una tecla: la que sigue en esa dirección, saltando las horas sin clase. null si ahí no hay más o si va con otra tecla, que es del navegador (Alt o ⌘ y la flecha, Atrás). */
export function celdaTrasTecla<T extends Lugar>({ key: tecla, ...con }: Pick<KeyboardEvent, 'key' | 'altKey' | 'ctrlKey' | 'metaKey' | 'shiftKey'>, desde: Lugar, celdas: readonly T[], { dias, horas }: Marco): T | null {
  if (con.altKey || con.ctrlKey || con.metaKey || con.shiftKey) return null;
  const de = (dia: number, hora: string) => celdas.find((c) => c.dia === dia && c.hora === hora) ?? null;
  const primera = (camino: (T | null)[]) => camino.find((c) => c !== null) ?? null;
  const [i, j] = [dias.indexOf(desde.dia), horas.indexOf(desde.hora)];
  const enSuHora = (ds: number[]) => primera(ds.map((d) => de(d, desde.hora)));
  const enSuDia = (hs: string[]) => primera(hs.map((h) => de(desde.dia, h)));
  if (tecla === 'ArrowRight') return enSuHora(dias.slice(i + 1));
  if (tecla === 'ArrowLeft') return enSuHora(dias.slice(0, i).reverse());
  if (tecla === 'ArrowDown') return enSuDia(horas.slice(j + 1));
  if (tecla === 'ArrowUp') return enSuDia(horas.slice(0, j).reverse());
  if (tecla === 'Home') return enSuHora(dias);
  if (tecla === 'End') return enSuHora([...dias].reverse());
  return null;
}
