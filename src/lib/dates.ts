const TZ = 'America/Cancun';
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

// Crear el formateador cuesta; se hace una sola vez.
const FORMATTER = new Intl.DateTimeFormat('en-US', {
  timeZone: TZ,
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

const LONG = new Intl.DateTimeFormat('es-MX', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long' });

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
