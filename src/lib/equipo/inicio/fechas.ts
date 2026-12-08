import { weekdayOf } from '@/lib/booking/time';

/** `weekdayOf` cuenta desde el lunes (0). */
const DIAS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** '2026-12-10' → 'jueves 10'. */
export const diaConNumero = (date: string) => `${DIAS[weekdayOf(date)]} ${Number(date.slice(8, 10))}`;

/** '2026-12-10' → 'jueves'. */
export const nombreDelDia = (date: string) => DIAS[weekdayOf(date)];

/** '2026-12-09' → 'miércoles 9 de diciembre'. */
export const fechaLarga = (date: string) => `${diaConNumero(date)} de ${MESES[Number(date.slice(5, 7)) - 1]}`;

// El saludo según la hora del estudio (hasta las 12, hasta las 19 y después) ya existe: `greetingFor(now)` en
// `src/lib/greeting.ts`, con su prueba en `tests/greeting.test.ts`. No se repite aquí.
