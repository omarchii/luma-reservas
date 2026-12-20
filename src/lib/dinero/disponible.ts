import { and, eq, ne, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { DbOrTx } from '@/db';
import { payment, refund } from '@/db/schema';
import { isUuid } from '@/lib/validation';

export type DineroDeVenta = { pagadoCents: number; excesoCents: number; traspasadoCents: number; reembolsadoCents: number; disponibleCents: number };

/**
 * El dinero de una venta (spec §5.2), con la misma cuenta que la revisión de la base (`dinero_revisar_venta`, A2):
 * pagado = sus pagos `pagado`, con los de más y los traspasos que recibe; traspasado = lo que pasó a otra venta (pagos
 * `traspaso` `pagado` que salen de uno suyo); reembolsado = sus reembolsos que no quedaron `fallido`;
 * disponible = pagado − traspasado − reembolsado. Los pagos de más cuentan, para poder devolverlos. Sin candado: quien
 * decide con esto bloquea antes la venta.
 */
export async function dineroDeVenta(db: DbOrTx, saleId: string): Promise<DineroDeVenta> {
  if (!isUuid(saleId)) return { pagadoCents: 0, excesoCents: 0, traspasadoCents: 0, reembolsadoCents: 0, disponibleCents: 0 };
  const [p] = await db
    .select({
      pagado: sql<number>`coalesce(sum(${payment.amountCents}), 0)::int`,
      exceso: sql<number>`coalesce(sum(${payment.amountCents}) filter (where ${payment.excess}), 0)::int`,
    })
    .from(payment)
    .where(and(eq(payment.saleId, saleId), eq(payment.status, 'pagado')));
  const origen = alias(payment, 'origen');
  const [t] = await db
    .select({ traspasado: sql<number>`coalesce(sum(${payment.amountCents}), 0)::int` })
    .from(payment)
    .innerJoin(origen, eq(origen.id, payment.fromPaymentId))
    .where(and(eq(origen.saleId, saleId), eq(payment.method, 'traspaso'), eq(payment.status, 'pagado')));
  const [r] = await db
    .select({ reembolsado: sql<number>`coalesce(sum(${refund.amountCents}), 0)::int` })
    .from(refund)
    .where(and(eq(refund.saleId, saleId), ne(refund.status, 'fallido')));
  return {
    pagadoCents: p.pagado,
    excesoCents: p.exceso,
    traspasadoCents: t.traspasado,
    reembolsadoCents: r.reembolsado,
    disponibleCents: p.pagado - t.traspasado - r.reembolsado,
  };
}
