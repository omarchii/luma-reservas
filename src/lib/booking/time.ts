import { STUDIO_TZ, laOLas, timeLabel } from '@/lib/dates';

/** La hora del estudio (`STUDIO_TZ`). Cancún no cambia de horario desde 2015: siempre va 5 horas detrás de UTC. */
const OFFSET = '-05:00';
const DAY_MS = 24 * 60 * 60_000;
/** «Lun»…«Dom». Es copia de `DIAS_ABREV` (`@/lib/fechas-es`) a propósito: importarla haría un ciclo, porque `fechas-es.ts` importa `weekdayOf` de este archivo. */
const DAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
/** Meses abreviados: la base de los nombres cortos (`alumna/fechas.ts` la reexporta). */
export const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

// Crear el formateador cuesta; se hace una sola vez.
const FORMATTER = new Intl.DateTimeFormat('en-US', {
  timeZone: STUDIO_TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

function parts(d: Date) {
  return Object.fromEntries(FORMATTER.formatToParts(d).map((x) => [x.type, x.value])) as Record<'year' | 'month' | 'day' | 'hour' | 'minute', string>;
}

/** El día de Cancún de un instante: "2026-11-25". */
export function studioDate(d: Date): string {
  const p = parts(d);
  return `${p.year}-${p.month}-${p.day}`;
}

/** La hora de Cancún de un instante: "07:00". */
export function studioTime(d: Date): string {
  const p = parts(d);
  return `${p.hour}:${p.minute}`;
}

/** El instante de una fecha y hora de Cancún ("2026-11-25", "07:00"). */
export function studioInstant(date: string, time: string): Date {
  return new Date(`${date}T${time}:00${OFFSET}`);
}

// Las fechas sin hora se operan a mediodía UTC: así ningún redondeo las cambia de día.
const noon = (date: string) => Date.parse(`${date}T12:00:00Z`);

/** "2026-12-01" y que sea un día que existe (no "2026-02-30"). */
export function isRealDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const t = noon(value);
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === value;
}

export function addDays(date: string, n: number): string {
  return new Date(noon(date) + n * DAY_MS).toISOString().slice(0, 10);
}

/** El mismo día un año después ("2026-12-12" → "2027-12-12"); del 29 de febrero, el 28. */
export function unAnoDespues(date: string): string {
  const igual = `${String(Number(date.slice(0, 4)) + 1).padStart(4, '0')}${date.slice(4)}`;
  return isRealDate(igual) ? igual : `${igual.slice(0, 8)}28`;
}

/** Días de calendario de `from` a `to` (negativo si `to` es antes). */
export function daysBetween(from: string, to: string): number {
  return Math.round((noon(to) - noon(from)) / DAY_MS);
}

/** 0 = lunes … 6 = domingo, igual que el horario de atención (`src/lib/settings/hours.ts`). */
export function weekdayOf(date: string): number {
  return (new Date(noon(date)).getUTCDay() + 6) % 7;
}

/** El lunes de la semana de esa fecha. */
export const lunesDe = (date: string) => addDays(date, -weekdayOf(date));

/** "07:00" → "7:00 AM". Vive en `src/lib/dates.ts` (que también la usa); se exporta aquí para que nadie cambie su `import`. */
export { timeLabel };

/**
 * «a las 8:00 AM», pero «a la 1:00 PM»: el artículo de una hora («13:00», «01:15»). Va con `timeLabel` y vale para
 * pantallas, avisos, correo y push (`src/lib/alumna/fechas.ts` lo vuelve a exportar). Vive en `src/lib/dates.ts`, que
 * también lo usa en el panel («a la 1:20 p. m.») y del que este archivo ya depende.
 */
export { laOLas };

/** «las 8:00 AM», «la 1:00 PM»: la hora con su artículo, para «a las …» y «hasta las …». */
export const laHora = (time: string) => `${laOLas(time)} ${timeLabel(time)}`;

/** "2026-11-23" → "Lun 23 nov". */
export function dayLabelShort(date: string): string {
  const [, m, d] = date.split('-').map(Number);
  return `${DAYS[weekdayOf(date)]} ${d} ${MONTHS[m - 1]}`;
}

/** "2026-12-15" → "15 dic". */
export function dayMonth(date: string): string {
  const [, m, d] = date.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]}`;
}
