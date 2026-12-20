import { eq, sql } from 'drizzle-orm';
import type { Tx } from '@/db';
import { folioCounter, type ReceiptKind } from '@/db/schema';
import { formatoFolio } from './folio';
import type { ReglasDinero } from './reglas';

/**
 * El siguiente folio de ese tipo (spec §10, carrera 16): toma la fila de `folio_counter` (la crea en 1 si falta) y la deja
 * bloqueada hasta el fin de la transacción; si la transacción se deshace, el número no se gasta y no quedan huecos. Es el
 * **último candado** del orden (spec §9): se pide al final, con todo lo demás ya hecho, para tenerlo el menor tiempo. El
 * prefijo es el del ajuste en ese momento; el recibo guarda su copia.
 */
export async function siguienteFolioTx(tx: Tx, kind: ReceiptKind, reglas: ReglasDinero): Promise<{ prefix: string; number: number; folio: string }> {
  await tx.insert(folioCounter).values({ kind, nextNumber: 1 }).onConflictDoNothing({ target: folioCounter.kind });
  const [fila] = await tx
    .update(folioCounter)
    .set({ nextNumber: sql`${folioCounter.nextNumber} + 1` })
    .where(eq(folioCounter.kind, kind))
    .returning({ siguiente: folioCounter.nextNumber });
  const number = fila.siguiente - 1;
  const prefix = kind === 'pago' ? reglas.recibo.prefijoPagos : reglas.recibo.prefijoDevoluciones;
  return { prefix, number, folio: formatoFolio(prefix, number) };
}
