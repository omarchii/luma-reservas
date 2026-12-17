import { eq, sql } from 'drizzle-orm';
import type { Tx } from '@/db';
import { payment, refund, sale } from '@/db/schema';
import { isUuid } from '@/lib/validation';

/*
 * Los candados del dinero, en el orden único de la spec del dinero §9 (I1). Antes de todos, solo el aviso y el reloj que lo
 * vuelve a aplicar: la fila de `gateway_event`. Luego:
 *   1. caja, compartido (`candadoCaja`): solo lo que crea movimientos de caja; el corte lo toma exclusivo y ningún otro;
 *   2. clases, ordenadas por id (`lockClass`, `lockClasses`);
 *   3. alumna (`lockStudentRow` o `lockStudent`); varias, ordenadas por id;
 *   4. ventas, ordenadas por id (`bloquearVentas`);
 *   5. pagos y luego reembolsos, cada uno ordenado por id (`bloquearPagos`, `bloquearReembolsos`);
 *   6. código o regalo (3e);
 *   7. contador de folio (`siguienteFolioTx`, folios.ts).
 * Ventas, pagos y reembolsos van con FOR NO KEY UPDATE, como clases y alumnas (core.ts): con FOR UPDATE, cada alta con llave
 * a la venta (renglón, pago, reembolso, movimiento de caja, recibo) chocaría con el candado. Lo que no sabe de antemano qué
 * toca lee primero sin candado, bloquea en este orden y vuelve a leer («leer primero, bloquear después»).
 */

export type SaleRow = typeof sale.$inferSelect;
export type PaymentRow = typeof payment.$inferSelect;
export type RefundRow = typeof refund.$inferSelect;

/**
 * La caja, hasta el fin de la transacción: `compartido` para lo que crea movimientos de caja (cobrar, devolver en caja,
 * corregir formas, entradas y retiros); `exclusivo`, solo el corte. Quien vende lo toma antes de `lockClass` (spec §9).
 */
export async function candadoCaja(tx: Tx, modo: 'compartido' | 'exclusivo'): Promise<void> {
  if (modo === 'compartido') await tx.execute(sql`select pg_advisory_xact_lock_shared(hashtext('luma:caja'))`);
  else await tx.execute(sql`select pg_advisory_xact_lock(hashtext('luma:caja'))`);
}

/** Los ids en el orden de los candados: solo uuids, en minúsculas (como los guarda Postgres), sin repetir y de menor a mayor. */
const enOrden = (ids: readonly string[]) => [...new Set(ids.filter(isUuid).map((id) => id.toLowerCase()))].sort();

/** Bloquea las ventas que existan, de menor a mayor id. Las que no existen no están en el resultado. */
export async function bloquearVentas(tx: Tx, ids: readonly string[]): Promise<Map<string, SaleRow>> {
  const out = new Map<string, SaleRow>();
  for (const id of enOrden(ids)) {
    const [row] = await tx.select().from(sale).where(eq(sale.id, id)).for('no key update');
    if (row) out.set(row.id, row);
  }
  return out;
}

/** Bloquea los pagos que existan, de menor a mayor id. Después de las ventas. */
export async function bloquearPagos(tx: Tx, ids: readonly string[]): Promise<Map<string, PaymentRow>> {
  const out = new Map<string, PaymentRow>();
  for (const id of enOrden(ids)) {
    const [row] = await tx.select().from(payment).where(eq(payment.id, id)).for('no key update');
    if (row) out.set(row.id, row);
  }
  return out;
}

/** Bloquea los reembolsos que existan, de menor a mayor id. Después de los pagos. */
export async function bloquearReembolsos(tx: Tx, ids: readonly string[]): Promise<Map<string, RefundRow>> {
  const out = new Map<string, RefundRow>();
  for (const id of enOrden(ids)) {
    const [row] = await tx.select().from(refund).where(eq(refund.id, id)).for('no key update');
    if (row) out.set(row.id, row);
  }
  return out;
}
