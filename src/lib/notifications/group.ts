import { dayLabel } from '@/lib/dates';

// Crear el formateador cuesta; se hace una sola vez. Misma hora de Cancún que formatWhen.
const TIME = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Cancun', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

/** "10:42" (hora de Cancún): dentro de un día ya agrupado no hace falta repetir la fecha. */
export function timeLabel(date: Date): string {
  const p = Object.fromEntries(TIME.formatToParts(date).map((x) => [x.type, x.value]));
  return `${p.hour}:${p.minute}`;
}

/**
 * Agrupa los avisos (ya ordenados del más nuevo al más viejo) por día, con la misma etiqueta que la
 * actividad de Inicio: "Hoy", "Ayer" o "lunes 17 de noviembre".
 */
export function groupByDay<T extends { createdAt: Date }>(items: T[], now: Date): { label: string; items: T[] }[] {
  const days: { label: string; items: T[] }[] = [];
  for (const it of items) {
    const label = dayLabel(it.createdAt, now);
    let day = days.at(-1);
    if (!day || day.label !== label) days.push((day = { label, items: [] }));
    day.items.push(it);
  }
  return days;
}
