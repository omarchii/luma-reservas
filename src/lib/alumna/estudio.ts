import { eq } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { reformer } from '@/db/schema';
import { horasPara } from '@/lib/booking/horario-version';
import { addDays, studioDate } from '@/lib/booking/time';

export type Estudio = {
  /** Lo que dura una clase, en minutos. */
  minutos: number;
  /** Cuántas personas caben: los reformers en uso. */
  cupo: number;
};

/**
 * Lo que la vitrina dice del estudio (`Vitrina`, `Precios`; y la duración de una clase extra, plan de la 2b). Sale de las
 * horas del horario que valen esa semana (de hoy a hoy + 6, cada fecha con su versión: `horasPara`) y de los reformers en
 * uso, no de constantes. La duración es la que más se repite entre las clases de esa semana.
 */
export async function loadEstudio(db: DbOrTx, now: Date = new Date()): Promise<Estudio> {
  const today = studioDate(now);
  const [horas, reformers] = await Promise.all([
    horasPara(db, today, addDays(today, 6)),
    db.select({ id: reformer.id }).from(reformer).where(eq(reformer.inUse, true)),
  ]);
  return { minutos: masComun([...horas.values()].flat().map((h) => h.durationMinutes)) ?? 50, cupo: reformers.length };
}

/** La que más se repite; en empate, la menor. */
function masComun(xs: number[]): number | null {
  const n = new Map<number, number>();
  for (const x of xs) n.set(x, (n.get(x) ?? 0) + 1);
  let best: number | null = null;
  for (const [x, c] of n) if (best == null || c > n.get(best)! || (c === n.get(best)! && x < best)) best = x;
  return best;
}
