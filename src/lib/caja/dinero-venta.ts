import { asc, eq } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { DbOrTx } from '@/db';
import { CAJA_METHODS, payment, refund, sale, type CajaMethod, type PaymentMethod } from '@/db/schema';
import type { RefundRow, SaleRow } from '@/lib/dinero/candados';
import { isUuid } from '@/lib/validation';
import type { CodigoCaja } from './errores';
import type { FormaCaja, LineaCaja } from './tipos';

export type PagoLeido = {
  id: string; method: PaymentMethod; amountCents: number; status: string; correctionId: string | null; registeredBy: string | null;
  createdAt: Date; fromPaymentId: string | null; originPaymentId: string | null;
  /** En un `traspaso`, la forma con que entró ese dinero la primera vez (`origin_payment_id`). */
  origenMethod: PaymentMethod | null;
};
export type DineroLeido = { venta: SaleRow; pagos: PagoLeido[]; reembolsos: RefundRow[] };

const esDeCaja = (m: string): m is CajaMethod => (CAJA_METHODS as readonly string[]).includes(m);
const DE_PASARELA: readonly string[] = ['en_linea', 'spei'];

/** La venta con sus pagos y sus reembolsos, o null. Sin candado: quien decide con esto bloquea antes la venta. */
export async function leerDineroDeVenta(db: DbOrTx, saleId: string): Promise<DineroLeido | null> {
  if (!isUuid(saleId)) return null;
  const [venta] = await db.select().from(sale).where(eq(sale.id, saleId));
  if (!venta) return null;
  const origen = alias(payment, 'origen');
  const pagos = await db
    .select({
      id: payment.id, method: payment.method, amountCents: payment.amountCents, status: payment.status, correctionId: payment.correctionId,
      registeredBy: payment.registeredBy, createdAt: payment.createdAt, fromPaymentId: payment.fromPaymentId, originPaymentId: payment.originPaymentId, origenMethod: origen.method,
    })
    .from(payment)
    .leftJoin(origen, eq(origen.id, payment.originPaymentId))
    .where(eq(payment.saleId, saleId))
    .orderBy(asc(payment.createdAt), asc(payment.id));
  const reembolsos = await db.select().from(refund).where(eq(refund.saleId, saleId)).orderBy(asc(refund.createdAt), asc(refund.id));
  return { venta, pagos, reembolsos };
}

/** Suma por forma, en el orden de `CAJA_METHODS`, sin las que quedan en 0. */
export function sumarFormas(lineas: readonly { method: FormaCaja; amountCents: number }[]): LineaCaja[] {
  return CAJA_METHODS.map((method) => ({ method, amountCents: lineas.filter((l) => l.method === method).reduce((s, l) => s + l.amountCents, 0) })).filter((l) => l.amountCents > 0);
}
/** Lo cobrado en esta venta, por forma (`formas` de la lista). Un traspaso no está aquí: es `anticipoCents`. */
export const formasDeCaja = (d: DineroLeido): LineaCaja[] =>
  sumarFormas(d.pagos.flatMap((p) => (p.status === 'pagado' && esDeCaja(p.method) ? [{ method: p.method, amountCents: p.amountCents }] : [])));
/** Con qué forma entró todo el dinero en pie de la venta, también el que llegó por un cambio (D6). */
export const formasPorOrigen = (d: DineroLeido): LineaCaja[] =>
  sumarFormas(
    d.pagos.flatMap((p) => {
      const forma = p.method === 'traspaso' ? p.origenMethod : p.method;
      return p.status === 'pagado' && forma && esDeCaja(forma) ? [{ method: forma, amountCents: p.amountCents }] : [];
    }),
  );
/** De qué venta es cada pago de origen (`origin_payment_id`), con su folio y cuándo se vendió. Lo lee `ventasDeOrigen` (dia.ts). */
export type OrigenDePago = ReadonlyMap<string, { saleId: string; folio: string | null; cuando: Date }>;
export type ParteDelRegreso = { method: FormaCaja; amountCents: number; de: string | null };
/**
 * Lo mismo que `formasPorOrigen`, sin juntar lo que viene de ventas distintas (F1, F3): una parte por forma y venta de origen.
 * Primero lo de las otras ventas, de la más vieja a la más nueva, con su folio; al final lo de esta, con `de` en null.
 */
export function partesPorOrigen(d: DineroLeido, origenes: OrigenDePago): ParteDelRegreso[] {
  const partes = new Map<string, ParteDelRegreso & { cuando: number }>();
  for (const p of d.pagos) {
    const forma = p.method === 'traspaso' ? p.origenMethod : p.method;
    if (p.status !== 'pagado' || !forma || !esDeCaja(forma)) continue;
    const o = p.method === 'traspaso' ? origenes.get(p.originPaymentId!) : null;
    if (o === undefined) throw new Error(`El pago ${p.id} no tiene venta de origen.`);
    const llave = `${o?.saleId ?? ''}|${forma}`;
    const antes = partes.get(llave);
    partes.set(llave, { method: forma, amountCents: (antes?.amountCents ?? 0) + p.amountCents, de: o?.folio ?? null, cuando: o ? o.cuando.getTime() : Infinity });
  }
  const lugar = (m: FormaCaja) => CAJA_METHODS.indexOf(m);
  return [...partes.values()]
    .sort((a, b) => (a.cuando === b.cuando ? (a.de ?? '').localeCompare(b.de ?? '') || lugar(a.method) - lugar(b.method) : a.cuando - b.cuando))
    .map(({ method, amountCents, de }) => ({ method, amountCents, de }));
}
export const anticipoDe = (d: DineroLeido): number => d.pagos.filter((p) => p.method === 'traspaso' && p.status === 'pagado').reduce((s, p) => s + p.amountCents, 0);
export const vieneDeUnCambio = (d: DineroLeido): boolean => d.pagos.some((p) => p.method === 'traspaso');

/** Por qué esta venta no se corrige, no se cambia ni se anula en el 3c, por su dinero (D8), o null. */
export function porQueNoElDinero(d: DineroLeido): Extract<CodigoCaja, 'YA_ANULADA' | 'VENTA_EN_LINEA' | 'YA_DEVUELTA'> | null {
  if (d.venta.status === 'anulada') return 'YA_ANULADA';
  const enLinea = d.venta.channel !== 'caja' || d.pagos.some((p) => DE_PASARELA.includes(p.method) || (p.origenMethod !== null && DE_PASARELA.includes(p.origenMethod)));
  if (enLinea) return 'VENTA_EN_LINEA';
  return d.reembolsos.some((r) => r.status !== 'fallido') ? 'YA_DEVUELTA' : null;
}
