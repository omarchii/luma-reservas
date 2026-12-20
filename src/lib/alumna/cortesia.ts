import 'server-only';
import { and, asc, eq, gt, gte, inArray, isNotNull, isNull } from 'drizzle-orm';
import { z } from 'zod';
import type { DbOrTx } from '@/db';
import { cortesiaVista, sale, saleLine, studentPackage } from '@/db/schema';
import { balanceSql } from '@/lib/booking/core';
import { parseInput } from '@/lib/validation';
import type { Regalo } from './regalo-texto';

const NO_ENCONTRADO = 'No encontramos ese regalo.';
/** Cuántas se leen y se marcan de una vez (la hoja enseña a lo más estas). */
const MAX_IDS = 20;

/**
 * Las cortesías que el estudio le dio y todavía no ve (G1): ventas con `cortesia` sin su fila en `cortesia_vista`, cuyo
 * paquete no ha vencido (`hoy`, día de Cancún). Sin Ilimitado: el boleto enseña un número y no está dibujado sin él
 * («Choques», 10). Las de antes de la `0028` ya están marcadas (Decidido 2). En el orden en que se dieron. Desde el 3a, de
 * `sale` (las del 2 se copiaron con su mismo id, así que sus marcas siguen valiendo): la venta pagada de cortesía, su
 * renglón 1 (las de caja traen uno) y el paquete que entregó, sin los anulados (spec del dinero, §3.9).
 *
 * Las clases son las que le quedan de ese paquete al abrir la app (su saldo, con los ajustes del estudio y lo ya
 * reservado), no las que traía al darlo (T22): si Gerencia corrigió 12 a 3, la hoja dice 3. Con 0 (quitada o devuelta)
 * no se lista, y tampoco se marca vista (leer no escribe): si después le vuelven a dar clases en ese paquete, sale con
 * ellas, como la vencida a la que le regresan el día.
 */
export async function cortesiasSinVer(db: DbOrTx, studentId: string, hoy: string): Promise<Regalo[]> {
  const quedan = balanceSql(studentPackage.id);
  const rows = await db
    .select({ saleId: sale.id, clases: quedan, vence: studentPackage.expiresOn })
    .from(sale)
    .innerJoin(saleLine, and(eq(saleLine.saleId, sale.id), eq(saleLine.position, 1)))
    .innerJoin(studentPackage, eq(studentPackage.id, saleLine.packageId))
    .leftJoin(cortesiaVista, eq(cortesiaVista.saleId, sale.id))
    .where(
      and(
        eq(sale.studentId, studentId),
        eq(sale.cortesia, true),
        eq(sale.status, 'pagada'),
        isNull(cortesiaVista.saleId),
        isNull(studentPackage.voidedAt),
        isNotNull(studentPackage.classes),
        gte(studentPackage.expiresOn, hoy),
        gt(quedan, 0),
      ),
    )
    .orderBy(asc(sale.createdAt), asc(sale.id))
    // Las 20 más viejas: las que la marca acepta de una vez. Las demás salen en la apertura siguiente.
    .limit(MAX_IDS);
  return rows.map((r) => ({ saleId: r.saleId, clases: r.clases, vence: r.vence }));
}

const vistaSchema = z.object({ ids: z.array(z.guid({ error: NO_ENCONTRADO })).min(1, NO_ENCONTRADO).max(MAX_IDS, NO_ENCONTRADO) });

/**
 * «¡Gracias!» (o bajarla deslizando): ya vio esos regalos. Los ids vienen del aparato: solo cuentan las ventas que son
 * suyas y de cortesía (se leen aquí, con la alumna de la sesión); las demás se ignoran. Una sola vez: la segunda no cambia
 * la fecha (`cortesia_vista` es solo de agregar y su llave es la venta). Devuelve cuántas marcó.
 */
export async function marcarCortesiasVistas(db: DbOrTx, studentId: string, raw: unknown, now: Date): Promise<number> {
  const { ids } = parseInput(vistaSchema, raw);
  const suyas = await db
    .select({ id: sale.id })
    .from(sale)
    .where(and(inArray(sale.id, ids), eq(sale.studentId, studentId), eq(sale.cortesia, true)));
  if (suyas.length === 0) return 0;
  const marcadas = await db
    .insert(cortesiaVista)
    .values(suyas.map((s) => ({ saleId: s.id, studentId, seenAt: now })))
    .onConflictDoNothing({ target: cortesiaVista.saleId })
    .returning({ id: cortesiaVista.saleId });
  return marcadas.length;
}
