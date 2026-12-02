import { eq } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { reformer, scheduleSlot } from '@/db/schema';

export type Estudio = {
  /** Lo que dura una clase, en minutos. */
  minutos: number;
  /** Cuántas personas caben: los reformers en uso. */
  cupo: number;
};

/** Lo que la vitrina dice del estudio (`Vitrina`, `Precios`). Sale de las horas activas y de los reformers en uso, no de constantes. */
export async function loadEstudio(db: DbOrTx): Promise<Estudio> {
  const [slots, reformers] = await Promise.all([
    db.select({ minutos: scheduleSlot.durationMinutes }).from(scheduleSlot).where(eq(scheduleSlot.active, true)),
    db.select({ id: reformer.id }).from(reformer).where(eq(reformer.inUse, true)),
  ]);
  return { minutos: masComun(slots.map((s) => s.minutos)) ?? 50, cupo: reformers.length };
}

/** La que más se repite; en empate, la menor. */
function masComun(xs: number[]): number | null {
  const n = new Map<number, number>();
  for (const x of xs) n.set(x, (n.get(x) ?? 0) + 1);
  let best: number | null = null;
  for (const [x, c] of n) if (best == null || c > n.get(best)! || (c === n.get(best)! && x < best)) best = x;
  return best;
}
