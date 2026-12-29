import { and, asc, eq, isNotNull } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { classSession } from '@/db/schema';

/** Las cuentas del periodo, sin la base. En una pantalla, importa `periodo-fechas`: este archivo trae la base. */
export * from './periodo-fechas';

/** El día de la primera clase que se dio y se cerró; null si no hay ninguna. */
export async function primeraClaseCerrada(db: DbOrTx): Promise<string | null> {
  const [fila] = await db
    .select({ dia: classSession.localDate })
    .from(classSession)
    .where(and(eq(classSession.status, 'programada'), isNotNull(classSession.closedAt)))
    .orderBy(asc(classSession.localDate))
    .limit(1);
  return fila?.dia ?? null;
}
