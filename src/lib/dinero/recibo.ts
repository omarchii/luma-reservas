import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import type { DbOrTx, Tx } from '@/db';
import { payment, receipt, refund, sale, saleLine, student } from '@/db/schema';
import { studioDate } from '@/lib/booking/time';
import { SEED_SETTINGS } from '@/lib/content/seed-data';
import { fullAddress } from '@/lib/settings/address';
import { getSetting } from '@/lib/settings/service';
import { formatoFolio } from './folio';
import { siguienteFolioTx } from './folios';
import { ivaDe } from './iva';
import { FORMAS_RECIBO, reciboSnapshotSchema, type FormaRecibo, type ReciboSnapshot } from './recibo-esquema';
import { getReglasDinero, type ReglasDinero } from './reglas';

/*
 * Los recibos (spec del dinero §10): folio consecutivo por tipo y la copia de lo que dijo (`snapshot`, versión 1, leída
 * con `reciboSnapshotSchema`). Se emiten dentro de la transacción que cobra o devuelve, con la venta (o el reembolso) ya
 * bloqueada por quien llama; lo único que bloquean es el folio, el último candado (spec §9). Corregir formas (3c)
 * sustituye el recibo de la misma venta con su propia función (`caja/recibo.ts`).
 */

type Emitido = { receiptId: string; folio: string };
type VentaRow = typeof sale.$inferSelect;
type PagoDelRecibo = ReciboSnapshot['pagos'][number];

/** Lo que el recibo copia de la tarjeta; nunca el número (regla 5). Lo que no se entiende se deja fuera. */
const detalleSchema = z
  .object({
    marca: z.string().min(1).max(40).optional().catch(undefined),
    ultimos4: z.string().regex(/^\d{4}$/).optional().catch(undefined),
    cartera: z.enum(['apple_pay', 'google_pay']).optional().catch(undefined),
    meses: z.number().int().min(1).max(48).optional().catch(undefined),
  })
  .catch({});

function formaDelRecibo(forma: FormaRecibo, montoCents: number, detail: unknown): PagoDelRecibo {
  const d = detalleSchema.parse(detail ?? {});
  return { forma, montoCents, marca: d.marca ?? null, ultimos4: d.ultimos4 ?? null, cartera: d.cartera ?? null, meses: d.meses ?? null };
}

/** En el orden de `FORMAS_RECIBO`; con la misma forma, por cuándo entró y por id. */
const porForma = (a: { method: string; createdAt: Date; id: string }, b: { method: string; createdAt: Date; id: string }) =>
  FORMAS_RECIBO.indexOf(a.method as FormaRecibo) - FORMAS_RECIBO.indexOf(b.method as FormaRecibo) ||
  a.createdAt.getTime() - b.createdAt.getTime() ||
  a.id.localeCompare(b.id);

function ivaDelRecibo(totalCents: number, reglas: ReglasDinero): ReciboSnapshot['iva'] {
  const { modo, tasa } = reglas.iva;
  if (modo === 'no_mostrar') return { modo, tasa, baseCents: null, ivaCents: null };
  return { modo, tasa, ...ivaDe(totalCents, tasa) };
}

async function estudioDelRecibo(db: DbOrTx, reglas: ReglasDinero): Promise<ReciboSnapshot['estudio']> {
  // Sin la fila (no debería pasar después de sembrar), la dirección que hoy enseña la web, como `buildPublicSite`.
  const direccion = (await getSetting(db, 'direccion'))?.value ?? SEED_SETTINGS.direccion;
  const { nombre, razonSocial, rfc } = reglas.recibo;
  return { nombre, direccion: fullAddress(direccion), razonSocial: razonSocial || null, rfc: rfc || null };
}

async function clienteDe(db: DbOrTx, v: VentaRow): Promise<string> {
  if (v.studentId) {
    const [a] = await db.select({ name: student.name, lastName: student.lastName }).from(student).where(eq(student.id, v.studentId));
    if (a) return `${a.name} ${a.lastName}`.trim();
  }
  if (v.buyerName) return v.buyerName;
  throw new Error(`La venta ${v.id} no dice a quién se le vendió.`);
}

async function renglonesDe(db: DbOrTx, saleId: string, saleLineId: string | null = null): Promise<ReciboSnapshot['renglones']> {
  const donde = saleLineId ? and(eq(saleLine.saleId, saleId), eq(saleLine.id, saleLineId)) : eq(saleLine.saleId, saleId);
  const filas = await db.select().from(saleLine).where(donde).orderBy(saleLine.position);
  return filas.map((l) => ({ nombre: l.name, listaCents: l.listPriceCents, descuentoCents: l.discountCents, totalCents: l.totalCents, cortesia: l.cortesia }));
}

async function ventaDe(db: DbOrTx, saleId: string): Promise<VentaRow> {
  const [v] = await db.select().from(sale).where(eq(sale.id, saleId));
  if (!v) throw new Error(`No existe la venta ${saleId}.`);
  return v;
}

/** Pide el folio (al final), revisa lo armado con el esquema y lo guarda vigente. Si algo falla, el folio no se gasta. */
async function guardar(
  tx: Tx,
  kind: 'pago' | 'devolucion',
  reglas: ReglasDinero,
  armar: (folio: string) => unknown,
  ligas: { saleId: string; refundId: string | null },
  now: Date,
): Promise<Emitido> {
  const f = await siguienteFolioTx(tx, kind, reglas);
  const snapshot = reciboSnapshotSchema.parse(armar(f.folio));
  const [r] = await tx
    .insert(receipt)
    .values({ kind, prefix: f.prefix, number: f.number, saleId: ligas.saleId, refundId: ligas.refundId, issuedAt: now, snapshot, status: 'vigente', replacedBy: null })
    .returning({ id: receipt.id });
  return { receiptId: r.id, folio: f.folio };
}

/**
 * El recibo de una venta que acaba de quedar `pagada` (spec §10): `null` si su total es 0 (cortesía o $0), sin gastar folio.
 * Lleva sus renglones y sus pagos `pagado` sin los de más, el estudio y el IVA del ajuste de ese momento, y el día de Cancún
 * del cobro (`sale.paid_at`, el `cobradoEn` de la pasarela; revisión del dinero, 4). `now` es la hora en que se emite
 * (`issued_at`): por la pasarela, la del aviso, que puede caer ya en otro día. Una venta que no está pagada, o que ya tiene
 * su recibo vigente, es un error del programa. `sustituyeA`: el vigente que este va a sustituir (`sustituirReciboPagoTx`, 3c).
 */
export async function emitirReciboPagoTx(tx: Tx, saleId: string, now: Date, opts: { sustituyeA?: string } = {}): Promise<Emitido | null> {
  const v = await ventaDe(tx, saleId);
  if (v.status !== 'pagada') throw new Error(`La venta ${saleId} no está pagada: todavía no lleva recibo.`);
  if (v.totalCents === 0) return null;
  const vigente = await reciboVigente(tx, { saleId });
  if (vigente && vigente.receiptId !== opts.sustituyeA) throw new Error(`La venta ${saleId} ya tiene su recibo.`);
  const reglas = await getReglasDinero(tx);
  const pagos = (await tx.select().from(payment).where(and(eq(payment.saleId, saleId), eq(payment.status, 'pagado'), eq(payment.excess, false))))
    .sort(porForma)
    .map((p) => formaDelRecibo(p.method, p.amountCents, p.detail));
  const base = {
    v: 1,
    tipo: 'pago',
    // `pagada ⇒ paid_at` es un CHECK de la base (A2): `?? now` solo calma a TypeScript.
    fecha: studioDate(v.paidAt ?? now),
    estudio: await estudioDelRecibo(tx, reglas),
    cliente: await clienteDe(tx, v),
    renglones: await renglonesDe(tx, saleId),
    pagos,
    iva: ivaDelRecibo(v.totalCents, reglas),
    totalCents: v.totalCents,
  };
  return guardar(tx, 'pago', reglas, (folio) => ({ ...base, folio }), { saleId, refundId: null }, now);
}

/**
 * El comprobante «D-» de un reembolso que acaba de quedar `hecho` (spec §10): la forma y el monto devueltos (a la tarjeta,
 * con la marca y los últimos 4 de su pago), los renglones de su venta (o el suyo, si es de un renglón), el IVA de lo
 * devuelto con el modo de ese momento y `devuelveDe`, el folio del último recibo de pago de la venta (o vacío). Guarda
 * también la venta. La fecha es el día de Cancún en que se devolvió (`refund.done_at`); `now`, la hora en que se emite.
 * Un reembolso que no está hecho, o que ya tiene su comprobante vigente, es un error del programa.
 */
export async function emitirReciboDevolucionTx(tx: Tx, refundId: string, now: Date): Promise<Emitido> {
  const [r] = await tx.select().from(refund).where(eq(refund.id, refundId));
  if (!r) throw new Error(`No existe el reembolso ${refundId}.`);
  if (r.status !== 'hecho') throw new Error(`El reembolso ${refundId} no está hecho: todavía no lleva comprobante.`);
  if (await reciboVigente(tx, { refundId })) throw new Error(`El reembolso ${refundId} ya tiene su comprobante.`);
  const v = await ventaDe(tx, r.saleId);
  const reglas = await getReglasDinero(tx);
  const [delPago] = r.paymentId ? await tx.select({ detail: payment.detail }).from(payment).where(eq(payment.id, r.paymentId)) : [];
  const [origen] = await tx
    .select({ prefix: receipt.prefix, number: receipt.number })
    .from(receipt)
    .where(and(eq(receipt.kind, 'pago'), eq(receipt.saleId, r.saleId)))
    .orderBy(desc(receipt.number))
    .limit(1);
  const base = {
    v: 1,
    tipo: 'devolucion',
    // `hecho ⇒ done_at` es un CHECK de la base (A2).
    fecha: studioDate(r.doneAt ?? now),
    estudio: await estudioDelRecibo(tx, reglas),
    cliente: await clienteDe(tx, v),
    renglones: await renglonesDe(tx, r.saleId, r.saleLineId),
    pagos: [formaDelRecibo(r.method, r.amountCents, r.method === 'pasarela' ? delPago?.detail : null)],
    iva: ivaDelRecibo(r.amountCents, reglas),
    totalCents: r.amountCents,
    devuelveDe: origen ? formatoFolio(origen.prefix, origen.number) : null,
  };
  return guardar(tx, 'devolucion', reglas, (folio) => ({ ...base, folio }), { saleId: r.saleId, refundId }, now);
}

/** Cancela un recibo vigente (al anular la venta, 3c; al revertirse su reembolso, E2). Ya cancelado: no hace nada. */
export async function cancelarReciboTx(tx: Tx, receiptId: string): Promise<void> {
  const [r] = await tx.select({ status: receipt.status }).from(receipt).where(eq(receipt.id, receiptId));
  if (!r) throw new Error(`No existe el recibo ${receiptId}.`);
  if (r.status === 'cancelado') return;
  if (r.status !== 'vigente') throw new Error(`El recibo ${receiptId} ya se sustituyó: se cancela el que lo sustituye.`);
  await tx.update(receipt).set({ status: 'cancelado' }).where(eq(receipt.id, receiptId));
}

/** El recibo vigente de una venta (el de pago) o de un reembolso (el «D-»), o `null`. */
export async function reciboVigente(db: DbOrTx, por: { saleId: string } | { refundId: string }): Promise<Emitido | null> {
  const de = 'saleId' in por ? and(eq(receipt.kind, 'pago'), eq(receipt.saleId, por.saleId)) : and(eq(receipt.kind, 'devolucion'), eq(receipt.refundId, por.refundId));
  const [r] = await db.select({ id: receipt.id, prefix: receipt.prefix, number: receipt.number }).from(receipt).where(and(de, eq(receipt.status, 'vigente'))).limit(1);
  return r ? { receiptId: r.id, folio: formatoFolio(r.prefix, r.number) } : null;
}

/** Lo que dijo un recibo, leído con su esquema (también los copiados del 2). Lanza si no es un recibo v1 bien armado. */
export function leerRecibo(snapshot: unknown): ReciboSnapshot {
  return reciboSnapshotSchema.parse(snapshot);
}
