/** La zona horaria del estudio. */
export const STUDIO_TZ = 'America/Cancun';
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

// Crear el formateador cuesta; se hace una sola vez.
const FORMATTER = new Intl.DateTimeFormat('en-US', {
  timeZone: STUDIO_TZ,
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

function parts(d: Date) {
  const p = Object.fromEntries(FORMATTER.formatToParts(d).map((x) => [x.type, x.value]));
  return { y: Number(p.year), m: Number(p.month), d: Number(p.day), time: `${p.hour}:${p.minute}` };
}

/** "hoy, 10:42" · "ayer, 18:05" · "12 nov, 10:42" · "12 nov 2025, 10:42" (hora de Cancún). */
export function formatWhen(date: Date, now = new Date()): string {
  const a = parts(date);
  const today = parts(now);
  const yesterday = parts(new Date(now.getTime() - 24 * 60 * 60 * 1000));
  if (a.y === today.y && a.m === today.m && a.d === today.d) return `hoy, ${a.time}`;
  if (a.y === yesterday.y && a.m === yesterday.m && a.d === yesterday.d) return `ayer, ${a.time}`;
  const day = `${a.d} ${MONTHS[a.m - 1]}`;
  return a.y === today.y ? `${day}, ${a.time}` : `${day} ${a.y}, ${a.time}`;
}

const LONG = new Intl.DateTimeFormat('es-MX', { timeZone: STUDIO_TZ, weekday: 'long', day: 'numeric', month: 'long' });

/** "Hoy" · "Ayer" · "lunes 17 de noviembre" (día de Cancún). */
export function dayLabel(date: Date, now = new Date()): string {
  const a = parts(date);
  const today = parts(now);
  const yesterday = parts(new Date(now.getTime() - 24 * 60 * 60 * 1000));
  if (a.y === today.y && a.m === today.m && a.d === today.d) return 'Hoy';
  if (a.y === yesterday.y && a.m === yesterday.m && a.d === yesterday.d) return 'Ayer';
  const p = Object.fromEntries(LONG.formatToParts(date).map((x) => [x.type, x.value]));
  return `${p.weekday} ${p.day} de ${p.month}`;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const LONG_DATE = new Intl.DateTimeFormat('es-MX', { timeZone: STUDIO_TZ, day: 'numeric', month: 'long', year: 'numeric' });

/** «a las 8:00», pero «a la 1:00»: el artículo de una hora de 24 («13:00», «01:15»). `booking/time.ts` lo vuelve a exportar. */
export const laOLas = (time: string) => (time.startsWith('13:') || time.startsWith('01:') ? 'la' : 'las');

/** "3:20 p. m." (hora de Cancún). */
function time12(time: string): string {
  const [h, m] = time.split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'a. m.' : 'p. m.'}`;
}

/** "07:00" → "7:00 AM". Vive aquí para que este archivo la use («Hoy, 3:20 PM» de Personas) sin ciclo; `booking/time.ts` la vuelve a exportar. */
export function timeLabel(time: string): string {
  const [h, m] = time.split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

/** Días de calendario (de Cancún) entre dos fechas. */
function calendarDays(from: Date, to: Date): number {
  const a = parts(from);
  const b = parts(to);
  return Math.round((Date.UTC(b.y, b.m - 1, b.d) - Date.UTC(a.y, a.m - 1, a.d)) / DAY_MS);
}

/** "12 de noviembre de 2026" (día de Cancún). */
export function longDate(date: Date): string {
  const p = Object.fromEntries(LONG_DATE.formatToParts(date).map((x) => [x.type, x.value]));
  return `${p.day} de ${p.month} de ${p.year}`;
}

/**
 * "Entró por última vez": "Ahora" · "Hoy, 3:20 PM" · "Ayer, 7:12 PM" · "Hace 3 días" · "Hace 2 semanas" ·
 * "12 de noviembre de 2026". Sin fecha: "Todavía no entra".
 */
export function lastSignInLabel(date: Date | null, now = new Date()): string {
  if (!date) return 'Todavía no entra';
  if (now.getTime() - date.getTime() < 5 * 60 * 1000) return 'Ahora';
  const days = calendarDays(date, now);
  if (days <= 0) return `Hoy, ${timeLabel(parts(date).time)}`;
  if (days === 1) return `Ayer, ${timeLabel(parts(date).time)}`;
  if (days < 7) return `Hace ${days} días`;
  if (days < 30) {
    const weeks = Math.floor(days / 7);
    return weeks === 1 ? 'Hace 1 semana' : `Hace ${weeks} semanas`;
  }
  return longDate(date);
}

/** Cuenta › Contraseña: "2 de noviembre" este año; "2 de noviembre de 2025" si es de otro (día de Cancún). */
export function longDateShort(date: Date, now = new Date()): string {
  return parts(date).y === parts(now).y ? longDate(date).replace(/ de \d{4}$/, '') : longDate(date);
}

/** Cuenta › Sesión: "hoy a las 12:40 p. m." · "ayer a la 1:12 p. m." · "el 12 de noviembre de 2026" (Cancún). */
export function sessionStartLabel(date: Date, now = new Date()): string {
  const days = calendarDays(date, now);
  const { time } = parts(date);
  if (days <= 0) return `hoy a ${laOLas(time)} ${time12(time)}`;
  if (days === 1) return `ayer a ${laOLas(time)} ${time12(time)}`;
  return `el ${longDate(date)}`;
}
