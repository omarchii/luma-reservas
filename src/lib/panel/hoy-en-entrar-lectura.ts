import 'server-only';
import { and, asc, eq } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { classSession } from '@/db/schema';
import { studioDate, studioTime } from '@/lib/booking/time';
import type { ClaseDeHoy } from './hoy-en-entrar';

/**
 * Las clases en pie de hoy (día de Cancún), para la barra de Entrar: solo la hora y lo que dura, nada de coaches ni
 * alumnas (la página no tiene sesión). Como `diaParaEquipo` (src/lib/equipo/dia.ts), por `localDate` y en orden.
 */
export async function clasesDeHoy(db: DbOrTx, now: Date): Promise<ClaseDeHoy[]> {
  const rows = await db
    .select({ startsAt: classSession.startsAt, minutos: classSession.durationMinutes })
    .from(classSession)
    .where(and(eq(classSession.localDate, studioDate(now)), eq(classSession.status, 'programada')))
    .orderBy(asc(classSession.startsAt));
  return rows.map((r) => ({ hora: studioTime(r.startsAt), minutos: r.minutos }));
}
