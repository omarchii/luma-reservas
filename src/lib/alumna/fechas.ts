/*
 * Fechas en palabras para la cuenta de la alumna. Reciben días de Cancún ("1995-03-14"), sin hora.
 */

export const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** Mis datos › Cumpleaños: "1995-03-14" → "14 de marzo" (spec, lectura 2: día y mes). */
export function birthdayLabel(iso: string): string {
  const [, m, d] = iso.split('-').map(Number);
  return `${d} de ${MESES[m - 1]}`;
}
