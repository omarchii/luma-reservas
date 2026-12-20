import { and, asc, eq, gt, isNull, lt, lte, or } from 'drizzle-orm';
import type { Db } from '@/db';
import { receipt, sale, student } from '@/db/schema';
import { alumnaOrigin } from '@/lib/alumna/host';
import { leerRecibo } from '@/lib/dinero/recibo';
import type { ReciboSnapshot } from '@/lib/dinero/recibo-esquema';
import { sendEmail } from '@/lib/email';
import { AlreadySentError, type EmailMessage } from '@/lib/email/drivers';

/** Arma el correo de un recibo. El texto es del dibujo (hueco H5): aquí solo se recibe. */
export type ArmarCorreoRecibo = (r: { snapshot: ReciboSnapshot; liga: string; correo: string }) => EmailMessage;
/** Spec 3b, §8: después de la primera falla, tres intentos más en 24 horas (a los 30 min, a las 3 h y a las 12 h). */
export const ESPERAS_CORREO_MIN = [30, 180, 720] as const;
/** El primero y sus tres reintentos; lo mismo que `receipt_email_attempts_check` (0 a 4). */
const MAX_INTENTOS = ESPERAS_CORREO_MIN.length + 1;

function leerSinLanzar(snapshot: unknown): ReciboSnapshot | null {
  try {
    return leerRecibo(snapshot);
  } catch {
    return null;
  }
}

/**
 * Spec 3b, §8: el recibo de cada venta en línea pagada se manda una sola vez, al correo de la cuenta. No es un aviso, así
 * que no lo apagan los interruptores. Solo lo llama el reloj de pagos (paso `recibos`, H5). Cada recibo va en su
 * transacción y con su fila tomada (`FOR NO KEY UPDATE SKIP LOCKED`, cambios al contrato 9): dos vueltas a la vez no
 * mandan el mismo.
 *
 * El correo sale con la transacción abierta y la fila tomada. Si el proceso muere después de mandar y antes de guardar, la
 * clave `recibo:<id>` hace que el proveedor conteste «ya se mandó» (`AlreadySentError`) en el reintento, y cuenta como
 * mandado.
 */
export async function mandarRecibosPendientes(
  db: Db,
  now: Date,
  o: { armar: ArmarCorreoRecibo; enviar?: (m: EmailMessage) => Promise<unknown>; tope?: number },
): Promise<{ mandados: number; fallidos: number }> {
  const enviar = o.enviar ?? sendEmail;
  const toca = and(
    eq(receipt.kind, 'pago'),
    eq(receipt.status, 'vigente'),
    isNull(receipt.emailedAt),
    lt(receipt.emailAttempts, MAX_INTENTOS),
    or(isNull(receipt.emailNextTryAt), lte(receipt.emailNextTryAt, now)),
  );
  // Spec 3b §8: solo ventas en línea con total mayor que cero (revisión, hallazgo 37). El 3a ya no emite recibo de una venta
  // de $0 (`emitirReciboPagoTx`): la condición es el respaldo, por si eso cambia. El canal y el total de una venta no cambian.
  const candidatos = await db
    .select({ id: receipt.id })
    .from(receipt)
    .innerJoin(sale, eq(sale.id, receipt.saleId))
    .where(and(toca, eq(sale.channel, 'en_linea'), gt(sale.totalCents, 0)))
    .orderBy(asc(receipt.issuedAt))
    .limit(o.tope ?? 20);
  if (candidatos.length === 0) return { mandados: 0, fallidos: 0 };
  const origen = alumnaOrigin();
  let mandados = 0;
  let fallidos = 0;
  for (const { id } of candidatos) {
    const r = await db.transaction(async (tx) => {
      const [f] = await tx
        .select({ saleId: receipt.saleId, snapshot: receipt.snapshot, intentos: receipt.emailAttempts })
        .from(receipt)
        .where(and(eq(receipt.id, id), toca))
        .for('no key update', { skipLocked: true });
      // Ya la tomó otra vuelta, ya salió o ya no le toca.
      if (!f || !f.saleId) return null;
      const [cuenta] = await tx.select({ email: student.email }).from(sale).innerJoin(student, eq(student.id, sale.studentId)).where(eq(sale.id, f.saleId));
      const snapshot = leerSinLanzar(f.snapshot);
      if (!cuenta || !snapshot) {
        // Una venta en línea siempre es de una cuenta (`student.email` es obligatorio) y su recibo siempre se lee; si no, se
        // marca con el tope y ya no se toma: un recibo roto no traba a los que vienen detrás (van del más viejo al más nuevo).
        await tx.update(receipt).set({ emailAttempts: MAX_INTENTOS, emailNextTryAt: null }).where(eq(receipt.id, id));
        console.error(`[recibos] el recibo ${id} no tiene a quién mandarse o no se pudo leer: no se manda`);
        return null;
      }
      const msg = o.armar({ snapshot, liga: `${origen}/cuenta/pagos/${f.saleId}`, correo: cuenta.email });
      try {
        await enviar({ ...msg, idempotencyKey: `recibo:${id}` });
      } catch (e) {
        if (!(e instanceof AlreadySentError)) {
          const espera = ESPERAS_CORREO_MIN[f.intentos];
          await tx
            .update(receipt)
            .set({ emailAttempts: f.intentos + 1, emailNextTryAt: espera !== undefined ? new Date(now.getTime() + espera * 60_000) : null })
            .where(eq(receipt.id, id));
          // Sin datos de la alumna en el registro: solo el recibo.
          console.error(`[recibos] no se pudo mandar el correo del recibo ${id}`, e instanceof Error ? e.name : 'error');
          return 'fallo' as const;
        }
      }
      await tx.update(receipt).set({ emailedAt: now, emailAttempts: f.intentos + 1, emailNextTryAt: null }).where(eq(receipt.id, id));
      return 'mandado' as const;
    });
    if (r === 'mandado') mandados++;
    if (r === 'fallo') fallidos++;
  }
  return { mandados, fallidos };
}
