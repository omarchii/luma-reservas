import { MONTHS, weekdayOf } from '@/lib/booking/time';

/*
 * Fechas en palabras para la cuenta de la alumna. Reciben días de Cancún ("1995-03-14"), sin hora.
 */

/* Los nombres de meses y días viven aquí y en ningún otro lado. Sin `db` ni `drizzle`: se puede importar desde el navegador. */

export const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** Mis datos › Cumpleaños: "1995-03-14" → "14 de marzo" (spec, lectura 2: día y mes). */
export function birthdayLabel(iso: string): string {
  const [, m, d] = iso.split('-').map(Number);
  return `${d} de ${MESES[m - 1]}`;
}

export const MES_CORTO = MONTHS;
export const DIAS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
export const DIAS_TITULO = DIAS.map((d) => d.charAt(0).toUpperCase() + d.slice(1));
/** «LUN», «MIÉ», «SÁB». */
export const DOW = DIAS.map((d) => d.slice(0, 3).toUpperCase());

/** "2026-12-08" → "martes 8 de diciembre". */
export function weekdayDateLabel(iso: string): string {
  return `${DIAS[weekdayOf(iso)]} ${birthdayLabel(iso)}`;
}
