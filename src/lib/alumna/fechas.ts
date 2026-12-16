import { MONTHS, addDays, weekdayOf } from '@/lib/booking/time';
import { DIAS, DIAS_TITULO, MESES, diaDeMes, fechaLarga } from '@/lib/fechas-es';
import { capitalizar } from '@/lib/text';

/*
 * Fechas en palabras para la cuenta de la alumna. Reciben días de Cancún ("1995-03-14"), sin hora.
 */

/* Los nombres de meses y días viven en `src/lib/fechas-es.ts` (panel y alumna) y en ningún otro lado: aquí se reexportan con los nombres de siempre. Sin `db` ni `drizzle`: se puede importar desde el navegador. */

/**
 * Que el renglón no se parta entre un número y la palabra de antes («miércoles 2», «las 8:00») ni entre la hora y su
 * AM o PM («8:00 AM»): esos espacios pasan a ser de los que no parten el renglón. Lo usan las frases del botón apagado
 * (Elegir lugar y la lista de espera).
 */
export const fijaN = (t: string) => t.replace(/ (\d|[AP]M\b)/g, '\u00a0$1');

export { DIAS, MESES };

/** Mis datos › Cumpleaños: "1995-03-14" → "14 de marzo" (spec, lectura 2: día y mes). */
export const birthdayLabel = diaDeMes;

/** «a las 8:00 AM», pero «a la 1:00 PM»: vive junto a `timeLabel` para que los avisos usen la misma. */
export { laOLas } from '@/lib/booking/time';

/** Lo mismo con la hora ya escrita («1:10 PM» → «la»; «9:30 AM» → «las»). */
export const laOLasEtiqueta = (label: string) => (label.startsWith('1:') ? 'la' : 'las');

export const MES_CORTO = MONTHS;
export { DIAS_TITULO };
/** «LUN», «MIÉ», «SÁB». */
export const DOW = DIAS.map((d) => d.slice(0, 3).toUpperCase());

/** "2026-12-08" → "martes 8 de diciembre". */
export const weekdayDateLabel = fechaLarga;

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
  return { eyebrow: m1 === m2 ? capitalizar(MESES[m1 - 1]) : `${capitalizar(MESES[m1 - 1])} y ${MESES[m2 - 1]}`, title: `Del ${d1} al ${d2}` };
}

/** El día en que se abre una clase para reservar: su fecha menos `abreDias` (lectura 1). Lo usan Elige tu lugar (`abreEl`) y la semana («Abre…»). */
export const abreElDia = (date: string, abreDias: number): string => addDays(date, -abreDias);

/**
 * «Abre…» de un día que todavía no abre (crítica 1, 2b): `manana` si se abre mañana; `dia`, «jue 17» (celular), con sus dos
 * partes `nombre` («jue») y `num` («17»); `diaPc`, «el jue 17» (computadora). Si cabe «mañana» o el nombre del día lo decide
 * la pantalla (la columna de 42 o más, y de 38 o más).
 */
export function abreDiaTexto(date: string, abreDias: number, today: string): { manana: boolean; nombre: string; num: string; dia: string; diaPc: string } {
  const abre = abreElDia(date, abreDias);
  const nombre = DIAS[weekdayOf(abre)].slice(0, 3);
  const num = String(Number(abre.slice(8)));
  const dia = `${nombre} ${num}`;
  return { manana: abre === addDays(today, 1), nombre, num, dia, diaPc: `el ${dia}` };
}
