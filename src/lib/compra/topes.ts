import { and, eq, gt, sql } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { paymentAttempt, sale } from '@/db/schema';
import { VENTANA_TOPES_MS } from './estado';

/*
 * Los topes contra quien prueba tarjetas (spec 3b §11.7), por alumna y en la última hora. Se cuentan con filas que llevan
 * su hora, no en la memoria del servidor, que se borra en cada despliegue. Los números están en `estado.ts` (G2).
 * El corte es `created_at > now - VENTANA_TOPES_MS` (estricto), el mismo que usa N1 para el quinto rechazo
 * (`cobroSinPagarTx`): si uno de los dos lo cambia, cambian los dos.
 */

const haceUnaHora = (now: Date) => new Date(now.getTime() - VENTANA_TOPES_MS);

/** Los rechazos de la pasarela de la alumna en la última hora (`payment_attempt`, uno por rechazo; lo escribe N1). */
export async function rechazosUltimaHora(db: DbOrTx, studentId: string, now: Date): Promise<number> {
  const [r] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(paymentAttempt)
    .where(and(eq(paymentAttempt.studentId, studentId), gt(paymentAttempt.createdAt, haceUnaHora(now))));
  return r.n;
}

/** Las compras en línea que empezó en la última hora, en el estado que estén (una cerrada también cuenta). */
export async function comprasUltimaHora(db: DbOrTx, studentId: string, now: Date): Promise<number> {
  const [r] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(sale)
    .where(and(eq(sale.studentId, studentId), eq(sale.channel, 'en_linea'), gt(sale.createdAt, haceUnaHora(now))));
  return r.n;
}
