import type { DayView, Horario } from '@/lib/alumna/horario';
import { DOW, rangeLabel, weekTitle } from '@/lib/alumna/fechas';
import { addDays, weekdayOf } from '@/lib/booking/time';

export type SemanaCol = { date: string; tag: string; day: number; hoy: boolean; /** Un día que todavía no ve (después de `hasta` y sin abrir antes): sin clases abiertas y apagado. */ fuera: boolean; dia: DayView | null };
export type Semana = { nombre: string; eyebrow: string; titulo: string; rango: string; cols: SemanaCol[]; /** Hay días que todavía no se abren. */ falta: boolean };

const NOMBRES = ['Estos 7 días', 'Los 7 que siguen'];

/**
 * La semana por páginas de 7 días desde hoy (decidido por el usuario el 2026-12-04, en lugar de las semanas de calendario de
 * la lectura 29): los días que ya pasaron no le sirven a la alumna. Hoy es la primera columna; sin clases en domingo, el
 * domingo no lleva columna (6 columnas para 7 días), igual que antes. Los días abiertos antes (`abiertos`, D-35) no salen
 * apagados y alargan las páginas hasta el último. Una página sin ningún día que vea no sale (y un domingo sin clases al final
 * de la ventana no abre una página sin nada).
 */
export function semanas(h: Pick<Horario, 'today' | 'hasta' | 'days'> & Partial<Pick<Horario, 'abiertos'>>): Semana[] {
  if (h.days.length === 0) return [];
  const domingo = h.days.some((d) => weekdayOf(d.date) === 6);
  const porFecha = new Map(h.days.map((d) => [d.date, d]));
  const abiertos = new Set(h.abiertos ?? []);
  const tope = [h.hasta, ...abiertos].sort().at(-1)!;
  const fuera = (date: string) => date > h.hasta && !abiertos.has(date);
  const out: Semana[] = [];
  for (let inicio = h.today; inicio <= tope; inicio = addDays(inicio, 7)) {
    const cols = Array.from({ length: 7 }, (_, i) => addDays(inicio, i))
      .filter((date) => domingo || weekdayOf(date) !== 6)
      .map((date) => ({ date, tag: DOW[weekdayOf(date)], day: Number(date.slice(8)), hoy: date === h.today, fuera: fuera(date), dia: porFecha.get(date) ?? null }));
    if (cols.every((c) => c.fuera)) continue;
    const first = cols[0].date;
    const last = cols.at(-1)!.date;
    const { eyebrow: mes, title } = weekTitle(first, last);
    // Una página de un solo mes lleva el año («Diciembre 2026»), como el dibujo; la que cruza de mes queda «Noviembre y diciembre».
    const eyebrow = first.slice(5, 7) === last.slice(5, 7) ? `${mes} ${first.slice(0, 4)}` : mes;
    out.push({ nombre: NOMBRES[out.length] ?? 'Más adelante', eyebrow, titulo: title, rango: rangeLabel(first, last), cols, falta: cols.some((c) => c.fuera) });
  }
  return out;
}
