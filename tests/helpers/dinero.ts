import { randomUUID } from 'node:crypto';
import { and, eq, inArray } from 'drizzle-orm';
import type { Db } from '@/db';
import {
  cashMovement,
  gatewayEvent,
  packageType,
  payment,
  refund,
  sale,
  saleLine,
  type CajaMethod,
  type EventType,
  type Provider,
} from '@/db/schema';
import { grantPackageTx } from '@/lib/booking/packages';
import { emitirReciboPagoTx } from '@/lib/dinero/recibo';
import { SISTEMA } from './booking';

/*
 * Ventas de prueba escritas directo en las tablas del dinero (D1), sin pasar por la caja ni por la pasarela: así las
 * pruebas de la base, del recibo y de lo que sigue (E1, E2, E5) arrancan de una venta en el estado que necesitan. Cada
 * una en su transacción: la base revisa al cerrarla que la venta sume sus renglones y sus pagos (A2). Usan el estudio de
 * `makeStudio` (tipos 'muestra', '12', '3' e 'ilimitado'). Las tareas que siguen la amplían.
 */

const MIN = 60_000;

export type VentaDePrueba = { saleId: string; saleLineId: string; totalCents: number };

/** Un pago `pendiente` por la pasarela (en línea o SPEI), sin referencia salvo que se dé. Una venta tiene a lo más uno (B2). */
export async function pagoPendienteDePrueba(
  db: Db,
  input: { saleId: string; amountCents: number; proveedor?: Provider; method?: 'en_linea' | 'spei'; referencia?: string; now?: Date },
): Promise<string> {
  const [p] = await db
    .insert(payment)
    .values({
      saleId: input.saleId,
      method: input.method ?? 'en_linea',
      amountCents: input.amountCents,
      status: 'pendiente',
      provider: input.proveedor ?? 'simulado',
      providerRef: input.referencia ?? null,
      excess: false,
      registeredBy: null,
      createdAt: input.now ?? new Date(),
    })
    .returning({ id: payment.id });
  return p.id;
}

/**
 * Una venta en línea `abierta` de la alumna, con un renglón del tipo `typeKey` a su precio de hoy, que vence a los
 * `minutos`. Con `pendiente`, también su pago `pendiente` por el total.
 */
export async function ventaAbiertaDePrueba(
  db: Db,
  input: {
    studentId: string;
    typeKey: string;
    minutos: number;
    now?: Date;
    pendiente?: { proveedor?: Provider; method?: 'en_linea' | 'spei'; referencia?: string };
  },
): Promise<VentaDePrueba & { expiresAt: Date; paymentId: string | null }> {
  const now = input.now ?? new Date();
  const expiresAt = new Date(now.getTime() + input.minutos * MIN);
  const venta = await db.transaction(async (tx) => {
    const [t] = await tx.select().from(packageType).where(eq(packageType.key, input.typeKey));
    if (!t) throw new Error(`No hay paquete «${input.typeKey}» en la base de prueba.`);
    const saleId = randomUUID();
    await tx.insert(sale).values({
      id: saleId,
      studentId: input.studentId,
      buyerName: null,
      channel: 'en_linea',
      status: 'abierta',
      listTotalCents: t.priceCents,
      discountCents: 0,
      totalCents: t.priceCents,
      cortesia: false,
      expiresAt,
      createdBy: null,
      createdAt: now,
      migrated: false,
      // `sale_terms_check` (3b, G1): toda venta en línea lleva la versión de los Términos.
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
    return { saleId, saleLineId: l.id, totalCents: t.priceCents };
  });
  const paymentId = input.pendiente
    ? await pagoPendienteDePrueba(db, { saleId: venta.saleId, amountCents: venta.totalCents, ...input.pendiente, now })
    : null;
  return { ...venta, expiresAt, paymentId };
}

/**
 * Lo que deja un aviso `cobro.pagado` sobre el pago, sin entregar (eso es de D3): `pagado`, con su referencia y lo que
 * trae de la tarjeta (`detail`), y, sin `excess`, su venta `abierta`, `vencida` o `cancelada` pasa a `pagada`. Con
 * `excess`, la venta no cambia: es un pago de más (B2).
 */
export async function pagoEnLineaPagadoDePrueba(
  db: Db,
  input: { paymentId: string; referencia?: string; excess?: boolean; detail?: Record<string, unknown>; now?: Date },
): Promise<void> {
  const now = input.now ?? new Date();
  await db.transaction(async (tx) => {
    const [p] = await tx.select().from(payment).where(eq(payment.id, input.paymentId));
    if (!p) throw new Error(`No existe el pago ${input.paymentId}.`);
    await tx
      .update(payment)
      .set({
        status: 'pagado',
        paidAt: now,
        excess: input.excess ?? false,
        ...(p.providerRef ? {} : { providerRef: input.referencia ?? `ref-${p.id}` }),
        ...(input.detail ? { detail: input.detail } : {}),
      })
      .where(eq(payment.id, p.id));
    if (!input.excess) {
      await tx
        .update(sale)
        .set({ status: 'pagada', paidAt: now })
        .where(and(eq(sale.id, p.saleId), inArray(sale.status, ['abierta', 'vencida', 'cancelada'])));
    }
  });
}

/**
 * Una venta de caja ya `pagada`, como la deja la caja: el paquete dado a la alumna (con `grantPackageTx` del sistema; la
 * entrega de verdad es de D3), su renglón ligado, sus pagos `pagado` (por omisión, todo en efectivo), un `cobro` de caja
 * por pago y, con `conRecibo`, su recibo. Con `cortesia`: en $0, con su precio de lista de descuento, sin pagos ni recibo.
 */
export async function ventaDeCajaDePrueba(
  db: Db,
  input: {
    studentId: string;
    typeKey: string;
    pagos?: { method: CajaMethod; amountCents: number }[];
    cortesia?: boolean;
    conRecibo?: boolean;
    por?: string;
    now?: Date;
  },
): Promise<VentaDePrueba & { packageId: string; paymentIds: string[]; recibo: { receiptId: string; folio: string } | null }> {
  const now = input.now ?? new Date();
  const por = input.por ?? null;
  return db.transaction(async (tx) => {
    const [t] = await tx.select().from(packageType).where(eq(packageType.key, input.typeKey));
    if (!t) throw new Error(`No hay paquete «${input.typeKey}» en la base de prueba.`);
    const cortesia = input.cortesia ?? false;
    const totalCents = cortesia ? 0 : t.priceCents;
    const pagos = cortesia ? [] : (input.pagos ?? [{ method: 'efectivo' as const, amountCents: t.priceCents }]);
    const pkg = await grantPackageTx(tx, SISTEMA, { studentId: input.studentId, typeKey: input.typeKey }, now);
    const saleId = randomUUID();
    await tx.insert(sale).values({
      id: saleId,
      studentId: input.studentId,
      buyerName: null,
      channel: 'caja',
      status: 'pagada',
      listTotalCents: t.priceCents,
      discountCents: t.priceCents - totalCents,
      totalCents,
      cortesia,
      expiresAt: null,
      createdBy: por,
      createdAt: now,
      paidAt: now,
      migrated: false,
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
        discountCents: t.priceCents - totalCents,
        totalCents,
        cortesia,
        packageId: pkg.id,
      })
      .returning({ id: saleLine.id });
    const paymentIds: string[] = [];
    for (const p of pagos) {
      const [row] = await tx
        .insert(payment)
        .values({
          saleId,
          method: p.method,
          amountCents: p.amountCents,
          status: 'pagado',
          provider: null,
          providerRef: null,
          excess: false,
          registeredBy: por,
          createdAt: now,
          paidAt: now,
        })
        .returning({ id: payment.id });
      paymentIds.push(row.id);
      await tx.insert(cashMovement).values({
        kind: 'cobro',
        method: p.method,
        amountCents: p.amountCents,
        paymentId: row.id,
        refundId: null,
        saleId,
        note: null,
        cutId: null,
        createdBy: por,
        createdAt: now,
      });
    }
    const recibo = input.conRecibo ? await emitirReciboPagoTx(tx, saleId, now) : null;
    return { saleId, saleLineId: l.id, totalCents, packageId: pkg.id, paymentIds, recibo };
  });
}

/**
 * Un reembolso a la pasarela contra un pago, como lo deja Devolver (3d): `pendiente`, con `dejar` en las clases y sin
 * referencia salvo que se dé. Con `status: 'fallido'`, pasa a `fallido` por su flecha (E1a).
 */
export async function reembolsoPasarelaDePrueba(
  db: Db,
  input: {
    saleId: string;
    paymentId: string;
    montoCents: number;
    status?: 'pendiente' | 'fallido';
    referencia?: string;
    retryOf?: string;
    proveedor?: Provider;
    now?: Date;
  },
): Promise<string> {
  const [r] = await db
    .insert(refund)
    .values({
      saleId: input.saleId,
      saleLineId: null,
      paymentId: input.paymentId,
      method: 'pasarela',
      amountCents: input.montoCents,
      status: 'pendiente',
      provider: input.proveedor ?? 'simulado',
      providerRef: input.referencia ?? null,
      classesEffect: 'dejar',
      classesRemoved: 0,
      retryOf: input.retryOf ?? null,
      note: 'Se lo devolvemos a su tarjeta',
      createdBy: null,
      createdAt: input.now ?? new Date(),
    })
    .returning({ id: refund.id });
  if (input.status === 'fallido') await db.update(refund).set({ status: 'fallido' }).where(eq(refund.id, r.id));
  return r.id;
}

/** Un aviso ya guardado en `gateway_event`, en el estado que pida la prueba (E1a). Por omisión: `otro`, sin aplicar. */
export async function avisoGuardadoDePrueba(
  db: Db,
  input: {
    tipo?: EventType;
    proveedor?: Provider;
    eventoId?: string;
    raw?: unknown;
    receivedAt?: Date;
    processedAt?: Date | null;
    result?: 'aplicado' | 'ignorado' | 'no_cuadra' | 'error' | null;
    paymentId?: string | null;
    refundId?: string | null;
    note?: string | null;
    attempts?: number;
    nextTryAt?: Date | null;
  } = {},
): Promise<string> {
  const eventoId = input.eventoId ?? `ev-${randomUUID()}`;
  const [e] = await db
    .insert(gatewayEvent)
    .values({
      provider: input.proveedor ?? 'simulado',
      eventId: eventoId,
      type: input.tipo ?? 'otro',
      raw: input.raw ?? { eventoId },
      receivedAt: input.receivedAt ?? new Date(),
      processedAt: input.processedAt ?? null,
      result: input.result ?? null,
      paymentId: input.paymentId ?? null,
      refundId: input.refundId ?? null,
      note: input.note ?? null,
      attempts: input.attempts ?? 0,
      nextTryAt: input.nextTryAt ?? null,
    })
    .returning({ id: gatewayEvent.id });
  return e.id;
}

/**
 * Anula una venta, solo en el dinero (Anular del 3c y 3d también cancela su «L-» y anula su paquete; aquí no), en una sola transacción: con `reembolso`, su reembolso a la pasarela
 * `pendiente` contra ese pago (sin referencia salvo que se dé), para que la venta quede con disponible cero (B3; lo cuida
 * la operación, no la base). Devuelve el id del reembolso, o null.
 */
export async function anularDePrueba(
  db: Db,
  input: { saleId: string; reembolso?: { paymentId: string; montoCents: number; referencia?: string }; por?: string; now?: Date },
): Promise<string | null> {
  const now = input.now ?? new Date();
  return db.transaction(async (tx) => {
    let refundId: string | null = null;
    if (input.reembolso) {
      const [r] = await tx
        .insert(refund)
        .values({
          saleId: input.saleId,
          saleLineId: null,
          paymentId: input.reembolso.paymentId,
          method: 'pasarela',
          amountCents: input.reembolso.montoCents,
          status: 'pendiente',
          provider: 'simulado',
          providerRef: input.reembolso.referencia ?? null,
          classesEffect: 'dejar',
          classesRemoved: 0,
          retryOf: null,
          note: 'Se lo devolvemos a su tarjeta',
          createdBy: input.por ?? null,
          createdAt: now,
        })
        .returning({ id: refund.id });
      refundId = r.id;
    }
    await tx
      .update(sale)
      .set({ status: 'anulada', voidedAt: now, voidedBy: input.por ?? 'gerencia', voidKind: 'anulada', voidNote: 'Prueba' })
      .where(eq(sale.id, input.saleId));
    return refundId;
  });
}

/**
 * Rehace una venta `pagada` como lo deja Rehacer (3c), en una sola transacción: una venta de caja nueva y `pagada` del
 * tipo `typeKey`, con un `traspaso` por cada pago `pagado` de la vieja (en su orden) hasta cubrir su total, y la vieja
 * `rehecha` (`replaced_by`). Lo que sobra se devuelve a la tarjeta: un reembolso `pendiente` contra el primer pago en
 * línea o SPEI de donde salió el dinero. La venta nueva no puede costar más de lo que había. Sin entregar (eso es de D3).
 * Límites (solo para las pruebas que la usan hoy): no deja el recibo viejo `sustituido`, calcula lo que sobra sin restar
 * reembolsos previos y devuelve todo lo que sobra contra la primera tarjeta; en otro caso la base lo rechazaría a la vista.
 */
export async function rehacerDePrueba(
  db: Db,
  input: { saleId: string; typeKey: string; por?: string; now?: Date },
): Promise<{ saleId: string; traspasos: string[]; refundId: string | null }> {
  const now = input.now ?? new Date();
  const por = input.por ?? null;
  return db.transaction(async (tx) => {
    const [t] = await tx.select().from(packageType).where(eq(packageType.key, input.typeKey));
    if (!t) throw new Error(`No hay paquete «${input.typeKey}» en la base de prueba.`);
    const pagos = (await tx.select().from(payment).where(and(eq(payment.saleId, input.saleId), eq(payment.status, 'pagado')))).sort(
      (a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id),
    );
    const pagado = pagos.reduce((s, p) => s + p.amountCents, 0);
    if (t.priceCents > pagado) throw new Error('rehacerDePrueba: la venta nueva cuesta más de lo pagado.');
    const saleId = randomUUID();
    await tx.insert(sale).values({
      id: saleId,
      studentId: (await tx.select({ studentId: sale.studentId }).from(sale).where(eq(sale.id, input.saleId)))[0].studentId,
      buyerName: null,
      channel: 'caja',
      status: 'pagada',
      listTotalCents: t.priceCents,
      discountCents: 0,
      totalCents: t.priceCents,
      cortesia: false,
      expiresAt: null,
      createdBy: por,
      createdAt: now,
      paidAt: now,
      migrated: false,
    });
    await tx.insert(saleLine).values({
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
    });
    const traspasos: string[] = [];
    let falta = t.priceCents;
    for (const p of pagos) {
      if (falta === 0) break;
      const monto = Math.min(falta, p.amountCents);
      const [row] = await tx
        .insert(payment)
        .values({
          saleId,
          method: 'traspaso',
          amountCents: monto,
          status: 'pagado',
          provider: null,
          providerRef: null,
          excess: false,
          fromPaymentId: p.id,
          originPaymentId: p.originPaymentId ?? p.id,
          registeredBy: por,
          createdAt: now,
          paidAt: now,
        })
        .returning({ id: payment.id });
      traspasos.push(row.id);
      falta -= monto;
    }
    await tx
      .update(sale)
      .set({ status: 'anulada', voidedAt: now, voidedBy: por ?? 'gerencia', voidKind: 'rehecha', voidNote: 'Cambió de paquete', replacedBy: saleId })
      .where(eq(sale.id, input.saleId));
    let refundId: string | null = null;
    const sobra = pagado - t.priceCents;
    if (sobra > 0) {
      const tarjeta = pagos.find((p) => p.method === 'en_linea' || p.method === 'spei');
      if (!tarjeta) throw new Error('rehacerDePrueba: lo que sobra solo se devuelve a la tarjeta.');
      const [r] = await tx
        .insert(refund)
        .values({
          saleId: input.saleId,
          saleLineId: null,
          paymentId: tarjeta.originPaymentId ?? tarjeta.id,
          method: 'pasarela',
          amountCents: sobra,
          status: 'pendiente',
          provider: tarjeta.provider ?? 'simulado',
          providerRef: null,
          classesEffect: 'dejar',
          classesRemoved: 0,
          retryOf: null,
          note: 'La diferencia, a su tarjeta',
          createdBy: por,
          createdAt: now,
        })
        .returning({ id: refund.id });
      refundId = r.id;
    }
    return { saleId, traspasos, refundId };
  });
}

/** Una venta que viene de un cambio, sin pasar por `cambiarVenta`: un traspaso por cada pago de la vieja y la diferencia en caja, con su paquete y su recibo. Con `studentId`, pasa a esa otra alumna; `por`, quien la cambió. */
export async function ventaConTraspasoDePrueba(
  db: Db,
  input: { viejaId: string; typeKey: string; diferencia: { method: CajaMethod; amountCents: number }[]; now: Date; studentId?: string; por?: string },
): Promise<{ saleId: string; packageId: string }> {
  const { now } = input;
  return db.transaction(async (tx) => {
    const [t] = await tx.select().from(packageType).where(eq(packageType.key, input.typeKey));
    const [vieja] = await tx.select().from(sale).where(eq(sale.id, input.viejaId));
    const pagos = await tx.select().from(payment).where(and(eq(payment.saleId, input.viejaId), eq(payment.status, 'pagado')));
    const saleId = randomUUID();
    const studentId = input.studentId ?? vieja.studentId!;
    const pkg = await grantPackageTx(tx, SISTEMA, { studentId, typeKey: input.typeKey }, now);
    await tx.insert(sale).values({ id: saleId, studentId, channel: 'caja', status: 'pagada', listTotalCents: t.priceCents, discountCents: 0, totalCents: t.priceCents, createdAt: now, paidAt: now });
    await tx.insert(saleLine).values({ saleId, position: 1, kind: 'paquete', packageTypeId: t.id, name: t.name, classes: t.classes, validityDays: t.validityDays, isTrial: t.isTrial, listPriceCents: t.priceCents, discountCents: 0, totalCents: t.priceCents, packageId: pkg.id });
    for (const p of pagos) {
      await tx.insert(payment).values({ saleId, method: 'traspaso', amountCents: p.amountCents, status: 'pagado', fromPaymentId: p.id, originPaymentId: p.originPaymentId ?? p.id, createdAt: now, paidAt: now });
    }
    for (const d of input.diferencia) {
      const [p] = await tx.insert(payment).values({ saleId, method: d.method, amountCents: d.amountCents, status: 'pagado', createdAt: now, paidAt: now }).returning({ id: payment.id });
      await tx.insert(cashMovement).values({ kind: 'cobro', method: d.method, amountCents: d.amountCents, paymentId: p.id, saleId, createdAt: now });
    }
    await tx.update(sale).set({ status: 'anulada', voidedAt: now, voidedBy: input.por ?? 'gerencia', voidKind: 'rehecha', replacedBy: saleId }).where(eq(sale.id, input.viejaId));
    await emitirReciboPagoTx(tx, saleId, now);
    return { saleId, packageId: pkg.id };
  });
}
