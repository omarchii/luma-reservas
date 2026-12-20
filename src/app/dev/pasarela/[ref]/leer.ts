// Lo que lee la página de prueba del simulado (E6): el cargo por su referencia y el estado del pago o del reembolso
// al que pertenece, para ver de un vistazo si el aviso que mandó un botón llegó y se aplicó.
import { eq } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { payment, refund, simulatedCharge } from '@/db/schema';

export type CargoSimulado = {
  ref: string;
  kind: string;
  amountCents: number;
  status: string;
  paymentId: string;
  refundId: string | null;
  estadoPago: string | null;
  estadoReembolso: string | null;
  updatedAt: Date;
};

export async function cargoSimulado(db: DbOrTx, ref: string): Promise<CargoSimulado | null> {
  const [c] = await db.select().from(simulatedCharge).where(eq(simulatedCharge.ref, ref));
  if (!c) return null;
  const [p] = await db.select({ status: payment.status }).from(payment).where(eq(payment.id, c.paymentId));
  const [r] = c.refundId ? await db.select({ status: refund.status }).from(refund).where(eq(refund.id, c.refundId)) : [];
  return {
    ref: c.ref,
    kind: c.kind,
    amountCents: c.amountCents,
    status: c.status,
    paymentId: c.paymentId,
    refundId: c.refundId,
    estadoPago: p?.status ?? null,
    estadoReembolso: r?.status ?? null,
    updatedAt: c.updatedAt,
  };
}
