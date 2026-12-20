import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import type { Db, DbOrTx, Tx } from '@/db';
import {
  classSession,
  packageType,
  payment,
  paymentAttempt,
  paymentHold,
  refund,
  sale,
  saleLine,
  type HoldCloseReason,
  type HoldStatus,
  type MotivoRechazo,
  type PaymentMethod,
  type PaymentStatus,
  type Provider,
  type RefundMethod,
  type RefundStatus,
  type SaleChannel,
  type SaleStatus,
} from '@/db/schema';

/*
 * Filas de dinero para las pruebas de la base (A1 a A4): las que piden los CHECK de cada estado, sin pasar por los
 * servicios. Las ventas de los servicios (caja, en línea) son de tests/helpers/dinero.ts (D1).
 */

/** La hora de las filas de prueba. */
export const AHORA = new Date('2026-12-20T16:00:00Z');

function cadena(err: unknown): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  let e: unknown = err;
  for (let i = 0; i < 6 && typeof e === 'object' && e !== null; i++) {
    out.push(e as Record<string, unknown>);
    e = (e as { cause?: unknown }).cause;
  }
  return out;
}

/** Los mensajes de toda la cadena (Drizzle envuelve el error de Postgres en `cause`), unidos. Vacío si no hay error. */
export const mensajeDe = (err: unknown): string =>
  cadena(err)
    .map((e) => e.message)
    .filter((m): m is string => typeof m === 'string')
    .join(' ← ');

/** El código de Postgres (23514, 23505, P0001…) de la cadena, o null. */
export const codigoDe = (err: unknown): string | null =>
  cadena(err)
    .map((e) => e.code)
    .find((c): c is string => typeof c === 'string' && /^[0-9A-Z]{5}$/.test(c)) ?? null;

class Deshacer extends Error {}

/**
 * Prepara filas y prueba algo en una transacción que **siempre se deshace**: las revisiones diferidas no llegan a correr.
 * Si `preparar` falla, la prueba está mal y el error sale tal cual; si falla `probar`, devuelve su error; si no, null.
 */
export async function intento<T>(db: Db, preparar: (tx: Tx) => Promise<T>, probar: (tx: Tx, p: T) => Promise<unknown>): Promise<unknown> {
  let fallo: unknown = null;
  try {
    await db.transaction(async (tx) => {
      const p = await preparar(tx);
      try {
        await probar(tx, p);
      } catch (e) {
        fallo = e ?? new Error('Falló sin error');
      }
      throw new Deshacer();
    });
  } catch (e) {
    if (!(e instanceof Deshacer)) throw e;
  }
  return fallo;
}

/** Guarda de verdad: las revisiones diferidas corren al confirmar. Devuelve el error, o null si se guardó. */
export async function guardar(db: Db, fn: (tx: Tx) => Promise<unknown>): Promise<unknown> {
  try {
    await db.transaction(async (tx) => {
      await fn(tx);
    });
    return null;
  } catch (e) {
    return e;
  }
}

/** El id del tipo de paquete por su clave ('12', 'muestra'…). */
export async function tipoId(db: DbOrTx, key: string): Promise<string> {
  const [t] = await db.select({ id: packageType.id }).from(packageType).where(eq(packageType.key, key));
  if (!t) throw new Error(`No hay tipo de paquete «${key}»: falta makeStudio`);
  return t.id;
}

export type VentaDePrueba = {
  studentId: string;
  typeId: string;
  status?: SaleStatus;
  /** Por omisión: caja si nace pagada o anulada; en línea si no. */
  channel?: SaleChannel;
  listCents?: number;
  totalCents?: number;
  cortesia?: boolean;
  id?: string;
};

/** Una venta con un renglón, en el estado que se pida y con las columnas que ese estado pide. */
export async function ventaDePrueba(tx: DbOrTx, v: VentaDePrueba): Promise<{ saleId: string; lineId: string }> {
  const saleId = v.id ?? randomUUID();
  const status = v.status ?? 'pagada';
  const channel = v.channel ?? (status === 'pagada' || status === 'anulada' ? 'caja' : 'en_linea');
  const lista = v.listCents ?? 210000;
  const total = v.cortesia ? 0 : (v.totalCents ?? lista);
  const pagada = status === 'pagada' || status === 'anulada';
  await tx.insert(sale).values({
    id: saleId,
    studentId: v.studentId,
    channel,
    status,
    listTotalCents: lista,
    discountCents: lista - total,
    totalCents: total,
    cortesia: v.cortesia ?? false,
    expiresAt: channel === 'caja' ? null : new Date(AHORA.getTime() + 3_600_000),
    createdAt: AHORA,
    paidAt: pagada ? AHORA : null,
    closedAt: status === 'vencida' || status === 'cancelada' ? AHORA : null,
    voidedAt: status === 'anulada' ? AHORA : null,
    voidKind: status === 'anulada' ? 'anulada' : null,
    // `sale_terms_check` (3b, G1): toda venta en línea lleva la versión de los Términos.
    termsVersion: channel === 'en_linea' ? 'prueba' : null,
  });
  const [l] = await tx
    .insert(saleLine)
    .values({
      saleId,
      position: 1,
      kind: 'paquete',
      packageTypeId: v.typeId,
      name: '12 clases',
      classes: 12,
      validityDays: 30,
      isTrial: false,
      listPriceCents: lista,
      discountCents: lista - total,
      totalCents: total,
      cortesia: v.cortesia ?? false,
    })
    .returning({ id: saleLine.id });
  return { saleId, lineId: l.id };
}

export type PagoDePrueba = {
  saleId: string;
  amountCents: number;
  method?: PaymentMethod;
  status?: PaymentStatus;
  excess?: boolean;
  fromPaymentId?: string;
  originPaymentId?: string;
  provider?: Provider;
};

/** Un pago en el estado que se pida (en línea: con pasarela, y con referencia si está pagado). */
export async function pagoDePrueba(tx: DbOrTx, p: PagoDePrueba): Promise<string> {
  const method = p.method ?? 'efectivo';
  const status = p.status ?? 'pagado';
  const enLinea = method === 'en_linea' || method === 'spei';
  const [row] = await tx
    .insert(payment)
    .values({
      saleId: p.saleId,
      method,
      amountCents: p.amountCents,
      status,
      provider: enLinea ? (p.provider ?? 'simulado') : null,
      providerRef: enLinea && status === 'pagado' ? `ref-${randomUUID()}` : null,
      excess: p.excess ?? false,
      fromPaymentId: p.fromPaymentId ?? null,
      originPaymentId: p.originPaymentId ?? null,
      createdAt: AHORA,
      paidAt: status === 'pagado' || status === 'anulado' ? AHORA : null,
      closedAt: status === 'fallido' || status === 'vencido' || status === 'anulado' ? AHORA : null,
    })
    .returning({ id: payment.id });
  return row.id;
}

export type ReembolsoDePrueba = {
  saleId: string;
  amountCents: number;
  method?: RefundMethod;
  status?: RefundStatus;
  paymentId?: string;
  saleLineId?: string;
  retryOf?: string;
  provider?: Provider;
};

/** Un reembolso (en caja, hecho, por omisión; a la pasarela, contra `paymentId`). Deja las clases como estaban. */
export async function reembolsoDePrueba(tx: DbOrTx, r: ReembolsoDePrueba): Promise<string> {
  const method = r.method ?? 'efectivo';
  const status = r.status ?? 'hecho';
  const pasarela = method === 'pasarela';
  const [row] = await tx
    .insert(refund)
    .values({
      saleId: r.saleId,
      saleLineId: r.saleLineId ?? null,
      paymentId: pasarela ? (r.paymentId ?? null) : null,
      method,
      amountCents: r.amountCents,
      status,
      provider: pasarela ? (r.provider ?? 'simulado') : null,
      classesEffect: 'dejar',
      retryOf: r.retryOf ?? null,
      note: 'Prueba',
      createdAt: AHORA,
      doneAt: status === 'hecho' ? AHORA : null,
    })
    .returning({ id: refund.id });
  return row.id;
}

export type LugarDePrueba = {
  saleId: string;
  studentId: string;
  classId: string;
  reformerId: string;
  expiresAt?: Date;
  status?: HoldStatus;
  closeReason?: HoldCloseReason;
  bookingId?: string;
  /** Cuándo se apartó (y, si nace cerrado, cuándo se cerró); `AHORA` por omisión. `compraDePrueba` pasa su `now`. */
  createdAt?: Date;
  /** La hora de la clase que ella vio al apartar (Fable 2, F1); por omisión, la que tiene la clase ahora. */
  classStartsAt?: Date;
};

/**
 * Un lugar apartado (3b, G1) en el estado que se pida, con las columnas que ese estado pide (`payment_hold_estado_check`):
 * cerrado a su `createdAt`, por `tiempo` si venció y por `otra_compra` si se soltó, salvo que se diga otra razón. Sin pasar
 * por `src/lib/compra/lugar.ts` ni bloquear la clase: es para las pruebas de la base.
 */
export async function lugarDePrueba(tx: DbOrTx, l: LugarDePrueba): Promise<string> {
  const status = l.status ?? 'apartado';
  const creado = l.createdAt ?? AHORA;
  const vista = l.classStartsAt ?? (await tx.select({ startsAt: classSession.startsAt }).from(classSession).where(eq(classSession.id, l.classId)))[0].startsAt;
  const [row] = await tx
    .insert(paymentHold)
    .values({
      saleId: l.saleId,
      studentId: l.studentId,
      classId: l.classId,
      reformerId: l.reformerId,
      expiresAt: l.expiresAt ?? new Date(creado.getTime() + 10 * 60_000),
      classStartsAt: vista,
      status,
      closeReason: l.closeReason ?? (status === 'vencido' ? 'tiempo' : status === 'soltado' ? 'otra_compra' : null),
      bookingId: l.bookingId ?? null,
      createdAt: creado,
      closedAt: status === 'apartado' ? null : creado,
    })
    .returning({ id: paymentHold.id });
  return row.id;
}

/** Un rechazo (3b, G1), por omisión `fondos` a `AHORA`. */
export async function intentoDePrueba(
  tx: DbOrTx,
  i: { paymentId: string; studentId: string; failureCode?: MotivoRechazo; createdAt?: Date; gatewayEventId?: string },
): Promise<string> {
  const [row] = await tx
    .insert(paymentAttempt)
    .values({ paymentId: i.paymentId, studentId: i.studentId, failureCode: i.failureCode ?? 'fondos', gatewayEventId: i.gatewayEventId ?? null, createdAt: i.createdAt ?? AHORA })
    .returning({ id: paymentAttempt.id });
  return row.id;
}
