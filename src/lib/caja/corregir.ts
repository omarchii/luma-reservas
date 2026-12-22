import { eq } from 'drizzle-orm';
import { z } from 'zod';
import type { Tx } from '@/db';
import { CAJA_METHODS, cashMovement, payment } from '@/db/schema';
import type { Equipo } from '@/lib/equipo/acceso';
import { PAGOS_NO_SUMAN, PAY_DE, comoPago } from '@/lib/equipo/ventas';
import { sumarFormas, type DineroLeido } from './dinero-venta';
import type { LineaCaja } from './tipos';

/** Una línea por forma, en centavos enteros y de más de cero. */
export const lineasSchema = z
  .array(z.object({ method: z.enum(CAJA_METHODS), amountCents: z.number().int(PAGOS_NO_SUMAN).positive(PAGOS_NO_SUMAN).max(10_000_000, PAGOS_NO_SUMAN) }), { error: PAGOS_NO_SUMAN })
  .max(CAJA_METHODS.length, PAGOS_NO_SUMAN)
  .refine((ls) => new Set(ls.map((l) => l.method)).size === ls.length, PAGOS_NO_SUMAN);

export const sumaDe = (ls: readonly LineaCaja[]) => ls.reduce((s, l) => s + l.amountCents, 0);
export const mismasLineas = (a: readonly LineaCaja[], b: readonly LineaCaja[]) => JSON.stringify(sumarFormas(a)) === JSON.stringify(sumarFormas(b));
/** «$2,100 en efectivo» o «$2,100: $1,000 en efectivo y $1,100 con tarjeta», como lo dice la bitácora de una venta. */
export const enPalabras = (ls: readonly LineaCaja[]) => comoPago(sumaDe(ls), sumarFormas(ls).map((l) => ({ method: PAY_DE[l.method], amountCents: l.amountCents })));

/** Los pagos de caja nuevos de una venta, cada uno con su `cobro` a la misma hora (`now`: hoy, aunque la venta sea de otro día, D1). */
export async function cobrarEnCajaTx(tx: Tx, e: Equipo, input: { saleId: string; lineas: readonly LineaCaja[]; correctionId: string | null }, now: Date): Promise<void> {
  for (const l of sumarFormas(input.lineas)) {
    const [p] = await tx
      .insert(payment)
      .values({ saleId: input.saleId, method: l.method, amountCents: l.amountCents, status: 'pagado', correctionId: input.correctionId, registeredBy: e.id, createdAt: now, paidAt: now })
      .returning({ id: payment.id });
    await tx.insert(cashMovement).values({ kind: 'cobro', method: l.method, amountCents: l.amountCents, paymentId: p.id, saleId: input.saleId, createdBy: e.id, createdAt: now });
  }
}

/**
 * Los pagos de caja en pie salen: quedan `anulado` y cada uno resta en caja con la hora de ahora (D4, D13). Un `traspaso` no
 * se toca. Un pago que ya trae su corrección la conserva: la base la anota una sola vez (`payment_inmutable`). `nota`: la de
 * anular, cuando no se cobró (la pide la spec §3.5 y el movimiento no se puede editar después); una corrección no lleva.
 */
export async function descobrarEnCajaTx(tx: Tx, e: Equipo, d: DineroLeido, porque: { correctionId: string } | { nota: string }, now: Date): Promise<void> {
  const correctionId = 'correctionId' in porque ? porque.correctionId : null;
  const note = 'nota' in porque ? porque.nota : null;
  for (const p of d.pagos) {
    if (p.status !== 'pagado' || (p.method !== 'efectivo' && p.method !== 'terminal' && p.method !== 'transferencia')) continue;
    await tx.update(payment).set({ status: 'anulado', closedAt: now, ...(correctionId && p.correctionId === null ? { correctionId } : {}) }).where(eq(payment.id, p.id));
    await tx.insert(cashMovement).values({ kind: 'cobro_anulado', method: p.method, amountCents: -p.amountCents, paymentId: p.id, saleId: d.venta.id, note, createdBy: e.id, createdAt: now });
  }
}
