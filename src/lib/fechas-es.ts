import { weekdayOf } from '@/lib/booking/time';
import { capitalizar } from '@/lib/text';

/*
 * Los nombres de meses y días en español, y los días en palabras, para el panel y la app de la alumna. Reciben días de
 * Cancún ("2026-12-08"), sin hora. Sin `db` ni `drizzle`: se puede importar desde el navegador. Viven aquí y en ningún
 * otro lado; `src/lib/alumna/fechas.ts` los reexporta con los nombres que ya usa la alumna. Los días cortos de
 * `src/lib/booking/time.ts` (`DAYS`) se quedan allá: este archivo importa `weekdayOf` de ahí y no puede haber ciclo.
 */

export const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'] as const;
/** Lunes primero, como `weekdayOf` (lunes = 0). */
export const DIAS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'] as const;
/** «Lun», «Mié», «Sáb»: el horario de atención, Ajustes › Horario y la bandeja de avisos. */
export const DIAS_ABREV = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'] as const;
/** «Lunes», «Miércoles», «Sábado»: calculado como lo calculaba `src/lib/alumna/fechas.ts:32`. Lo usan la alumna, el horario de atención (`DAYS`) y Ajustes › Horario (`DIAS`). */
export const DIAS_TITULO = DIAS.map((d) => capitalizar(d));

/** "2026-12-10" → "jueves". */
export const nombreDelDia = (iso: string) => DIAS[weekdayOf(iso)];

/** "2026-12-02" → "miércoles 2". */
export const diaConNumero = (iso: string) => `${nombreDelDia(iso)} ${Number(iso.slice(8, 10))}`;

/** "1995-05-03" → "3 de mayo". */
export const diaDeMes = (iso: string) => `${Number(iso.slice(8, 10))} de ${MESES[Number(iso.slice(5, 7)) - 1]}`;

/** "2026-12-08" → "martes 8 de diciembre". */
export const fechaLarga = (iso: string) => `${nombreDelDia(iso)} ${diaDeMes(iso)}`;
