import { eq } from 'drizzle-orm';
import type { Tx } from '@/db';
import { receipt } from '@/db/schema';
import { emitirReciboPagoTx } from '@/lib/dinero/recibo';

/**
 * El recibo nuevo que toma el lugar de otro (spec del dinero §10): al corregir cómo pagó, el de la misma venta; al cambiar,
 * el de la venta nueva sustituye al de la vieja. Primero nace el nuevo, con folio nuevo, y luego el viejo queda `sustituido`
 * por él en un solo UPDATE (`receipt_replaced_check`). Con la venta bloqueada: el folio es el último candado.
 */
export async function sustituirReciboPagoTx(tx: Tx, input: { viejoId: string; saleId: string }, now: Date): Promise<{ receiptId: string; folio: string }> {
  const nuevo = await emitirReciboPagoTx(tx, input.saleId, now, { sustituyeA: input.viejoId });
  if (!nuevo) throw new Error(`sustituirReciboPagoTx: la venta ${input.saleId} es de $0 y no lleva recibo.`);
  const filas = await tx.update(receipt).set({ status: 'sustituido', replacedBy: nuevo.receiptId }).where(eq(receipt.id, input.viejoId)).returning({ id: receipt.id });
  if (filas.length !== 1) throw new Error(`sustituirReciboPagoTx: no existe el recibo ${input.viejoId}.`);
  return nuevo;
}
