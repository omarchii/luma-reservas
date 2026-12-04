import type { DayView, Horario } from '@/lib/alumna/horario';
import { DOW, rangeLabel, weekTitle } from '@/lib/alumna/fechas';
import { addDays, daysBetween, weekdayOf } from '@/lib/booking/time';

export type SemanaCol = { date: string; tag: string; day: number; hoy: boolean; /** Antes de hoy o después de `hasta`: sin clases y apagado. */ fuera: boolean; /** Dentro de `fuera`: es antes de hoy (ya pasó), no después de `hasta`. */ antes: boolean; dia: DayView | null };
export type Semana = { nombre: string; eyebrow: string; titulo: string; rango: string; cols: SemanaCol[]; /** Hay días que todavía no se abren. */ falta: boolean };

const NOMBRES = ['Esta semana', 'La semana que sigue', 'En dos semanas'];

/** Las semanas de calendario que tocan lo que ya se puede reservar (lectura 29): de lunes a sábado, y domingo si hay clase en domingo. */
export function semanas(h: Pick<Horario, 'today' | 'hasta' | 'days'>): Semana[] {
  if (h.days.length === 0) return [];
  const domingo = h.days.some((d) => weekdayOf(d.date) === 6);
  const porFecha = new Map(h.days.map((d) => [d.date, d]));
  const out: Semana[] = [];
  // El nombre sale de la fecha, no del lugar en la lista: cuántas semanas hay entre su lunes y el de hoy. Sin clases en
  // domingo, el domingo ya es de la semana que empieza mañana («Esta semana» es la del 7 al 12 si hoy es domingo 6); un
  // sábado sin clases, en cambio, la primera página es «La semana que sigue».
  const lunesHoy = domingo || weekdayOf(h.today) !== 6 ? addDays(h.today, -weekdayOf(h.today)) : addDays(h.today, 1);
  // Desde el lunes de la semana del primer día con clases: un domingo sin clases no abre en la semana que ya pasó.
  const primero = h.days[0].date;
  for (let lunes = addDays(primero, -weekdayOf(primero)); lunes <= h.hasta; lunes = addDays(lunes, 7)) {
    const cols = Array.from({ length: domingo ? 7 : 6 }, (_, i) => {
      const date = addDays(lunes, i);
      return { date, tag: DOW[i], day: Number(date.slice(8)), hoy: date === h.today, fuera: date < h.today || date > h.hasta, antes: date < h.today, dia: porFecha.get(date) ?? null };
    });
    const first = cols[0].date;
    const last = cols.at(-1)!.date;
    const { eyebrow: mes, title } = weekTitle(first, last);
    // Una semana de un solo mes lleva el año («Diciembre 2026»), como el dibujo; la que cruza de mes queda «Noviembre y diciembre».
    const eyebrow = first.slice(5, 7) === last.slice(5, 7) ? `${mes} ${first.slice(0, 4)}` : mes;
    const n = Math.round(daysBetween(lunesHoy, lunes) / 7);
    out.push({ nombre: NOMBRES[n] ?? `En ${n} semanas`, eyebrow, titulo: title, rango: rangeLabel(first, last), cols, falta: cols.some((c) => c.date > h.hasta) });
  }
  return out;
}
