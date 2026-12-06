import { MONTHS, weekdayOf } from '@/lib/booking/time';

/*
 * Fechas en palabras para la cuenta de la alumna. Reciben días de Cancún ("1995-03-14"), sin hora.
 */

/* Los nombres de meses y días viven aquí y en ningún otro lado. Sin `db` ni `drizzle`: se puede importar desde el navegador. */

/**
 * Que el renglón no se parta entre un número y la palabra de antes («miércoles 2», «las 8:00») ni entre la hora y su
 * AM o PM («8:00 AM»): esos espacios pasan a ser de los que no parten el renglón. Lo usan las frases del botón apagado
 * (Elegir lugar y la lista de espera).
 */
export const fijaN = (t: string) => t.replace(/ (\d|[AP]M\b)/g, '\u00a0$1');

export const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** Mis datos › Cumpleaños: "1995-03-14" → "14 de marzo" (spec, lectura 2: día y mes). */
export function birthdayLabel(iso: string): string {
  const [, m, d] = iso.split('-').map(Number);
  return `${d} de ${MESES[m - 1]}`;
}

/** «a las 8:00 AM», pero «a la 1:00 PM»: el artículo de una hora («13:00»). */
export const laOLas = (time: string) => (time.startsWith('13:') || time.startsWith('01:') ? 'la' : 'las');

/** Lo mismo con la hora ya escrita («1:10 PM» → «la»; «9:30 AM» → «las»). */
export const laOLasEtiqueta = (label: string) => (label.startsWith('1:') ? 'la' : 'las');

export const MES_CORTO = MONTHS;
export const DIAS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
export const DIAS_TITULO = DIAS.map((d) => d.charAt(0).toUpperCase() + d.slice(1));
/** «LUN», «MIÉ», «SÁB». */
export const DOW = DIAS.map((d) => d.slice(0, 3).toUpperCase());

/** "2026-12-08" → "martes 8 de diciembre". */
export function weekdayDateLabel(iso: string): string {
  return `${DIAS[weekdayOf(iso)]} ${birthdayLabel(iso)}`;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const parts = (date: string) => date.split('-').map(Number) as [number, number, number];

/** «30 nov – 5 dic»; en el mismo mes, «7 – 12 dic». */
export function rangeLabel(first: string, last: string): string {
  const [, m1, d1] = parts(first);
  const [, m2, d2] = parts(last);
  return m1 === m2 ? `${d1} – ${d2} ${MES_CORTO[m2 - 1]}` : `${d1} ${MES_CORTO[m1 - 1]} – ${d2} ${MES_CORTO[m2 - 1]}`;
}

/** Arriba del cuadro de la semana en celular: «Noviembre y diciembre» y «Del 30 al 5» (7 días desde hoy, no una semana de lunes a sábado). */
export function weekTitle(first: string, last: string): { eyebrow: string; title: string } {
  const [, m1, d1] = parts(first);
  const [, m2, d2] = parts(last);
  return { eyebrow: m1 === m2 ? cap(MESES[m1 - 1]) : `${cap(MESES[m1 - 1])} y ${MESES[m2 - 1]}`, title: `Del ${d1} al ${d2}` };
}
