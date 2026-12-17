import { isNull } from 'drizzle-orm';
import type { Tx } from '@/db';
import { moneyReview } from '@/db/schema';

/*
 * «Por revisar» (spec del dinero, §7; decisión 10; B2, B3, B5, I8): el dinero que no se pudo anotar como una venta
 * normal. Cada cosa es una fila de `money_review` que nace en la misma transacción que su causa y no sale sola: sale
 * cuando Gerencia la marca «Ya lo revisé» (E1b). La pantalla llega con el 3b.
 */

/** Lo que causa una cosa de «Por revisar» (spec §7, la tabla). */
export type Causa =
  | { kind: 'aviso_no_cuadra' | 'aviso_error'; gatewayEventId: string }
  | { kind: 'pago_de_mas'; paymentId: string; saleId: string }
  | { kind: 'sin_entregar'; saleLineId: string; saleId: string }
  | { kind: 'reembolso_fallido' | 'reembolso_sin_respuesta'; refundId: string; saleId: string };

/** La fila de la causa: `cause_id` es la columna de su causa según `kind` (el CHECK de A1 lo exige). */
function filaDe(c: Causa) {
  switch (c.kind) {
    case 'aviso_no_cuadra':
    case 'aviso_error':
      return { kind: c.kind, causeId: c.gatewayEventId, gatewayEventId: c.gatewayEventId };
    case 'pago_de_mas':
      return { kind: c.kind, causeId: c.paymentId, paymentId: c.paymentId, saleId: c.saleId };
    case 'sin_entregar':
      return { kind: c.kind, causeId: c.saleLineId, saleLineId: c.saleLineId, saleId: c.saleId };
    case 'reembolso_fallido':
    case 'reembolso_sin_respuesta':
      return { kind: c.kind, causeId: c.refundId, refundId: c.refundId, saleId: c.saleId };
  }
}

/**
 * Anota una cosa en «Por revisar», en la transacción de su causa. La misma causa todavía sin revisar no se repite
 * (único parcial de A1 sobre `kind` y `cause_id`): `on conflict do nothing`. true si la anotó; false si ya estaba
 * (quien escribe su frase de bitácora solo la escribe con true).
 */
export async function aRevisarTx(tx: Tx, causa: Causa): Promise<boolean> {
  // Atado al único parcial: otro único que se sume después no se traga en silencio, sino que lanza.
  const filas = await tx
    .insert(moneyReview)
    .values(filaDe(causa))
    .onConflictDoNothing({ target: [moneyReview.kind, moneyReview.causeId], where: isNull(moneyReview.reviewedAt) })
    .returning({ id: moneyReview.id });
  return filas.length > 0;
}
