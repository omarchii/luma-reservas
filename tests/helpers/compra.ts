import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { packageType, sale, saleLine, type HoldCloseReason, type HoldStatus } from '@/db/schema';
import { inBookingTx } from '@/lib/booking/core';
import { aplicarAvisoTx, type ResultadoAviso } from '@/lib/pagos/aplicar';
import { avisoDe, cobroEs } from './avisos';
import { pagoPendienteDePrueba } from './dinero';
import { lugarDePrueba } from './dinero-filas';

/*
 * La compra en línea de prueba del 3b (G1). Arma lo que deja `empezarCompra` (K2) sin pasar por ella: la venta con lo que
 * pidió (`class_id`, `reformer_id`) y la versión de los Términos, su renglón con la copia del paquete, su pago pendiente y
 * su lugar apartado. Pagar va por `pagarCompraDePrueba`, que pasa por `aplicarAvisoTx` (entrega y, desde N1, reserva).
 * Una alumna tiene un solo lugar `apartado` a la vez (`payment_hold_alumna_idx`): la segunda compra con clase de la misma
 * alumna pasa `lugar: null` o un lugar cerrado.
 */

const MIN = 60_000;
/** Lo que dura un lugar por omisión: `minutosApartado` de arranque (10). */
const MINUTOS_LUGAR = 10;

/** El id y la copia de cada paquete que siembra `makeStudio` ('muestra', '12', '3', 'ilimitado'). */
export async function tipoDe(db: Db, key: string): Promise<{ id: string; name: string; priceCents: number; classes: number | null; validityDays: number }> {
  const [t] = await db.select().from(packageType).where(eq(packageType.key, key));
  if (!t) throw new Error(`No hay paquete «${key}» en la base de prueba.`);
  return t;
}

export type CompraDePruebaInput = {
  studentId: string;
  /** Su `createdAt`, el de su pago y el de su lugar. */
  now: Date;
  /** '12' por omisión. */
  typeKey?: string;
  /** La venta vence a los 30 minutos por omisión (`enLinea.minutosCobro` de arranque). */
  minutos?: number;
  classId?: string;
  /** Pide `classId` (`sale_pedido_check`). */
  reformerId?: string;
  /** `abierta` por omisión; `vencida` o `cancelada` nacen con `closedAt = now`. Pagada: `pagarCompraDePrueba`. */
  status?: 'abierta' | 'vencida' | 'cancelada';
  /** Omitido: pago `pendiente` con una referencia nueva. `{}`: sin referencia («no se abrió el pago»). `{ referencia }`: esa. `null`: sin pago. */
  pendiente?: { referencia?: string } | null;
  /** Omitido: con `classId` y `reformerId`, un lugar `apartado` que vence a los 10 minutos (o con la venta, si antes); sin clase, ninguno. `null`: ninguno. Con `status`, cerrado como lo pida (`lugarDePrueba`). */
  lugar?: { status?: HoldStatus; closeReason?: HoldCloseReason; expiresAt?: Date } | null;
};
export type CompraDePrueba = { saleId: string; saleLineId: string; paymentId: string | null; referencia: string | null; totalCents: number; expiresAt: Date; holdId: string | null };

export function compraDePrueba(db: Db, o: CompraDePruebaInput & { pendiente: null }): Promise<CompraDePrueba & { paymentId: null }>;
export function compraDePrueba(db: Db, o: CompraDePruebaInput & { pendiente?: { referencia?: string } }): Promise<CompraDePrueba & { paymentId: string }>;
export function compraDePrueba(db: Db, o: CompraDePruebaInput): Promise<CompraDePrueba>;
export async function compraDePrueba(db: Db, o: CompraDePruebaInput): Promise<CompraDePrueba> {
  if (o.reformerId && !o.classId) throw new Error('compraDePrueba: el reformer pide su clase (sale_pedido_check).');
  if (o.lugar && !(o.classId && o.reformerId)) throw new Error('compraDePrueba: un lugar pide su clase y su reformer.');
  const key = o.typeKey ?? '12';
  const [t] = await db.select().from(packageType).where(eq(packageType.key, key));
  if (!t) throw new Error(`No hay paquete «${key}» en la base de prueba.`);
  const saleId = randomUUID();
  const status = o.status ?? 'abierta';
  const expiresAt = new Date(o.now.getTime() + (o.minutos ?? 30) * MIN);
  const saleLineId = await db.transaction(async (tx) => {
    await tx.insert(sale).values({
      id: saleId,
      studentId: o.studentId,
      buyerName: null,
      channel: 'en_linea',
      status,
      listTotalCents: t.priceCents,
      discountCents: 0,
      totalCents: t.priceCents,
      cortesia: false,
      expiresAt,
      createdBy: null,
      createdAt: o.now,
      closedAt: status === 'abierta' ? null : o.now,
      migrated: false,
      classId: o.classId ?? null,
      reformerId: o.reformerId ?? null,
      termsVersion: 'prueba',
    });
    const [l] = await tx
      .insert(saleLine)
      .values({
        saleId,
        position: 1,
        kind: 'paquete',
        packageTypeId: t.id,
        name: t.name,
        classes: t.classes,
        validityDays: t.validityDays,
        isTrial: t.isTrial,
        listPriceCents: t.priceCents,
        discountCents: 0,
        totalCents: t.priceCents,
        cortesia: false,
      })
      .returning({ id: saleLine.id });
    return l.id;
  });
  const referencia = o.pendiente === null ? null : o.pendiente === undefined ? `ch_${randomUUID().slice(0, 8)}` : (o.pendiente.referencia ?? null);
  const paymentId =
    o.pendiente === null ? null : await pagoPendienteDePrueba(db, { saleId, amountCents: t.priceCents, referencia: referencia ?? undefined, now: o.now });
  const holdId =
    o.lugar !== null && o.classId && o.reformerId
      ? await db.transaction((tx) =>
          lugarDePrueba(tx, {
            saleId,
            studentId: o.studentId,
            classId: o.classId!,
            reformerId: o.reformerId!,
            createdAt: o.now,
            expiresAt: o.lugar?.expiresAt ?? new Date(Math.min(o.now.getTime() + MINUTOS_LUGAR * MIN, expiresAt.getTime())),
            status: o.lugar?.status,
            closeReason: o.lugar?.closeReason,
          }),
        )
      : null;
  return { saleId, saleLineId, paymentId, referencia, totalCents: t.priceCents, expiresAt, holdId };
}

/**
 * Paga la compra como lo hace un aviso `cobro.pagado` **confirmado** por la pasarela (revisión del plan, hallazgo 5:
 * `cobroPagadoTx` lanza con `confirmado: null`, `src/lib/pagos/aplicar.ts:121`). Pasa por `aplicarAvisoTx` entero.
 */
export function pagarCompraDePrueba(
  db: Db,
  c: { paymentId: string; referencia: string | null; totalCents: number },
  cobradoEn: Date,
  now: Date = cobradoEn,
): Promise<ResultadoAviso> {
  const aviso = avisoDe({ tipo: 'cobro.pagado', referencia: c.referencia, pagoId: c.paymentId, montoCents: c.totalCents, cobradoEn });
  const confirmado = cobroEs({ estado: 'pagado', referencia: c.referencia, montoCents: c.totalCents, cobradoEn, detalle: { marca: 'visa', ultimos4: '4242' } });
  return inBookingTx(db, (tx) => aplicarAvisoTx(tx, { proveedor: 'simulado', aviso, confirmado }, now));
}
