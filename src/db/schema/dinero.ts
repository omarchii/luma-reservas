import { sql } from 'drizzle-orm';
import { type AnyPgColumn, boolean, check, index, integer, jsonb, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { booking, classSession, packageType, reformer, student, studentPackage } from './booking';

const ts = (name: string) => timestamp(name, { withTimezone: true });

/*
 * El dinero (spec del dinero §3). Tablas y columnas en inglés; valores en español. Ninguna tabla se borra y casi nada se
 * edita: lo cuidan los disparadores de la migración (A2), que llevan en `libres` lo que sí cambia. Las columnas de quién
 * (`created_by`, `voided_by`, `registered_by`, `reviewed_by`) son `text` con el id de la cuenta, sin llave (I2). Las horas
 * del dinero no tienen valor por omisión: las pone el servicio con su `now`. Las listas de los CHECK repiten estas
 * constantes; tests/dinero-esquema.test.ts comprueba que digan lo mismo.
 */

export const SALE_CHANNELS = ['caja', 'en_linea', 'link'] as const;
export type SaleChannel = (typeof SALE_CHANNELS)[number];
/** Las flechas entre estados: src/lib/dinero/estados.ts (B1), las mismas que deja pasar `sale_inmutable()`. */
export const SALE_STATUSES = ['abierta', 'pagada', 'vencida', 'cancelada', 'anulada'] as const;
export type SaleStatus = (typeof SALE_STATUSES)[number];
export const VOID_KINDS = ['anulada', 'rehecha'] as const;
export type VoidKind = (typeof VOID_KINDS)[number];
/** `producto` queda reservado para el café (spec §19): no entra hasta que se construya. */
export const LINE_KINDS = ['paquete', 'regalo'] as const;
export type LineKind = (typeof LINE_KINDS)[number];
/** `saldo` queda reservado para el café (spec §19). */
export const PAYMENT_METHODS = ['efectivo', 'terminal', 'transferencia', 'en_linea', 'spei', 'traspaso'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
/** Las formas de caja: las únicas que mueven el cajón y el corte. */
export const CAJA_METHODS = ['efectivo', 'terminal', 'transferencia'] as const;
export type CajaMethod = (typeof CAJA_METHODS)[number];
export const PAYMENT_STATUSES = ['pendiente', 'pagado', 'fallido', 'vencido', 'anulado'] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];
export const PROVIDERS = ['simulado', 'conekta', 'stripe'] as const;
export type Provider = (typeof PROVIDERS)[number];
/** Los seis motivos de un rechazo (spec 3b §4): cada conductor traduce los suyos; el que no conoce va a `tecnico`. */
export const MOTIVOS_RECHAZO = ['fondos', 'datos', 'vencida', 'verificacion', 'banco', 'tecnico'] as const;
export type MotivoRechazo = (typeof MOTIVOS_RECHAZO)[number];
export const REFUND_METHODS = ['efectivo', 'terminal', 'transferencia', 'pasarela'] as const;
export type RefundMethod = (typeof REFUND_METHODS)[number];
export const REFUND_STATUSES = ['pendiente', 'hecho', 'fallido'] as const;
export type RefundStatus = (typeof REFUND_STATUSES)[number];
export const CLASSES_EFFECTS = ['quitar_paquete', 'quitar_clases', 'dejar'] as const;
export type ClassesEffect = (typeof CLASSES_EFFECTS)[number];
export const CASH_KINDS = ['cobro', 'cobro_anulado', 'devolucion', 'entrada', 'retiro'] as const;
export type CashKind = (typeof CASH_KINDS)[number];
export const CUT_KINDS = ['arranque', 'corte'] as const;
export type CutKind = (typeof CUT_KINDS)[number];
export const RECEIPT_KINDS = ['pago', 'devolucion'] as const;
export type ReceiptKind = (typeof RECEIPT_KINDS)[number];
export const RECEIPT_STATUSES = ['vigente', 'sustituido', 'cancelado'] as const;
export type ReceiptStatus = (typeof RECEIPT_STATUSES)[number];
/** Los avisos normalizados (spec §6; `cobro.rechazado` y `cobro.en_proceso`, spec 3b §6). */
export const EVENT_TYPES = [
  'cobro.pagado',
  'cobro.fallido',
  'cobro.rechazado',
  'cobro.en_proceso',
  'cobro.vencido',
  'reembolso.hecho',
  'reembolso.fallido',
  'reembolso.externo',
  'contracargo',
  'reembolso.revertido',
  'spei.recibido',
  'otro',
] as const;
export type EventType = (typeof EVENT_TYPES)[number];
export const EVENT_RESULTS = ['aplicado', 'ignorado', 'no_cuadra', 'error'] as const;
export type EventResult = (typeof EVENT_RESULTS)[number];
export const REVIEW_KINDS = ['aviso_no_cuadra', 'aviso_error', 'pago_de_mas', 'sin_entregar', 'reembolso_fallido', 'reembolso_sin_respuesta'] as const;
export type ReviewKind = (typeof REVIEW_KINDS)[number];
/** El lugar apartado mientras se paga (spec 3b §5): cuenta como ocupado mientras siga `apartado`, por su estado y no por su hora. */
export const HOLD_STATUSES = ['apartado', 'usado', 'vencido', 'soltado'] as const;
export type HoldStatus = (typeof HOLD_STATUSES)[number];
/** Por qué se cerró un lugar (spec 3b §5). `venta_en_caja` es de la muestra en línea: está en la lista aunque el 30 nadie la escribe. */
export const HOLD_CLOSE_REASONS = ['tiempo', 'clase_cancelada', 'clase_movida', 'reformer_fuera', 'reservo_aparte', 'otra_compra', 'venta_en_caja'] as const;
export type HoldCloseReason = (typeof HOLD_CLOSE_REASONS)[number];
/**
 * Por qué el estudio le cambió el reformer a un lugar apartado sin que ella lo pidiera (spec 3b §5.7; T13): `fuera`, su
 * reformer salió de uso; `cedido`, su reformer sigue en uso pero lo tomó una reserva movida de uno que salió.
 */
export const HOLD_REFORMER_CAMBIOS = ['fuera', 'cedido'] as const;
export type HoldReformerCambio = (typeof HOLD_REFORMER_CAMBIOS)[number];
/** Lo último que dijo la pasarela de un pago sin pagar (spec 3b §13); vacío si todavía no dice nada. */
export const GATEWAY_STATES = ['en_proceso', 'rechazado', 'no_pagado', 'sin_respuesta'] as const;
export type GatewayState = (typeof GATEWAY_STATES)[number];
export const SIMULATED_KINDS = ['cobro', 'reembolso'] as const;
export type SimulatedKind = (typeof SIMULATED_KINDS)[number];
/** Cobro: pendiente, en_proceso, pagado, fallido, vencido. Reembolso: pendiente, hecho, fallido (CHECK por tipo). */
export const SIMULATED_STATUSES = ['pendiente', 'en_proceso', 'pagado', 'fallido', 'vencido', 'hecho'] as const;
export type SimulatedStatus = (typeof SIMULATED_STATUSES)[number];

/** Lo que se guarda de la tarjeta (regla 5: nunca el número). Igual a `DetallePago` de src/lib/pagos/tipos.ts. */
export type PaymentDetail = { marca?: string; ultimos4?: string; cartera?: 'apple_pay' | 'google_pay'; meses?: number };
/** Lo que el conductor simulado recuerda de un cobro (C2, plan del 3a, Ajustes P8). */
export type SimulatedExtra = { motivo?: MotivoRechazo; intento?: string; cobradoEn?: string; enProceso?: boolean; mudo?: boolean };

/** La venta (spec §3.1). La de caja nace `pagada`; la en línea o por link, `abierta`. */
export const sale = pgTable(
  'sale',
  {
    /** El `ventaId` que manda la pantalla, sin valor por omisión: la misma venta repetida devuelve la primera. */
    id: uuid('id').primaryKey(),
    /** Vacío solo en un regalo comprado en caja por alguien sin cuenta (`buyer_name`). */
    studentId: text('student_id').references(() => student.id, { onDelete: 'restrict' }),
    buyerName: text('buyer_name'),
    channel: text('channel', { enum: SALE_CHANNELS }).notNull(),
    status: text('status', { enum: SALE_STATUSES }).notNull(),
    listTotalCents: integer('list_total_cents').notNull(),
    discountCents: integer('discount_cents').notNull(),
    totalCents: integer('total_cents').notNull(),
    /** Verdadero solo si todos sus renglones son cortesía (M1; lo revisa `sale_revisada`). */
    cortesia: boolean('cortesia').notNull().default(false),
    /** Hasta cuándo espera el pago una venta en línea o por link; vacío en caja. */
    expiresAt: ts('expires_at'),
    createdBy: text('created_by'),
    /** Sin valor por omisión (M6): «Llegó sin reserva» reconoce la venta por llevar la misma hora que su reserva. */
    createdAt: ts('created_at').notNull(),
    paidAt: ts('paid_at'),
    closedAt: ts('closed_at'),
    voidedAt: ts('voided_at'),
    voidedBy: text('voided_by'),
    voidKind: text('void_kind', { enum: VOID_KINDS }),
    voidNote: text('void_note'),
    /** La venta nueva, si se rehízo. Va en el mismo UPDATE que la anula. */
    replacedBy: uuid('replaced_by').references((): AnyPgColumn => sale.id, { onDelete: 'restrict' }),
    /** `true` en las copiadas del 2 (A3). */
    migrated: boolean('migrated').notNull().default(false),
    /**
     * Lo que pidió al comprar en línea (spec 3b §13): la clase y el reformer, vacíos si no llevaba clase. Se llenan al nacer y
     * no cambian: no van en `libres` de `sale_inmutable()`, así que quedan fijos solos.
     */
    classId: uuid('class_id').references(() => classSession.id, { onDelete: 'restrict' }),
    reformerId: uuid('reformer_id').references(() => reformer.id, { onDelete: 'restrict' }),
    /** La versión de los Términos que aceptó al comprar en línea (la de `getLegalTexts` ese día). Fija, como las dos de arriba. */
    termsVersion: text('terms_version'),
  },
  (t) => [
    index('sale_student_idx').on(t.studentId, t.createdAt),
    index('sale_status_expires_idx').on(t.status, t.expiresAt),
    index('sale_created_idx').on(t.createdAt),
    index('sale_replaced_idx').on(t.replacedBy),
    check('sale_buyer_check', sql`${t.studentId} is not null or ${t.buyerName} is not null`),
    check('sale_buyer_name_check', sql`char_length(${t.buyerName}) between 1 and 80`),
    check('sale_channel_check', sql`${t.channel} in ('caja', 'en_linea', 'link')`),
    check('sale_status_check', sql`${t.status} in ('abierta', 'pagada', 'vencida', 'cancelada', 'anulada')`),
    check(
      'sale_amounts_check',
      sql`${t.listTotalCents} >= 0 and ${t.discountCents} >= 0 and ${t.totalCents} >= 0 and ${t.totalCents} = ${t.listTotalCents} - ${t.discountCents}`,
    ),
    check('sale_cortesia_check', sql`not ${t.cortesia} or ${t.totalCents} = 0`),
    check('sale_expires_check', sql`(${t.channel} = 'caja') = (${t.expiresAt} is null)`),
    check('sale_paid_check', sql`${t.status} not in ('pagada', 'anulada') or ${t.paidAt} is not null`),
    check('sale_closed_check', sql`${t.status} not in ('vencida', 'cancelada') or ${t.closedAt} is not null`),
    check(
      'sale_void_check',
      sql`(${t.status} = 'anulada') = (${t.voidedAt} is not null) and (${t.status} = 'anulada') = (${t.voidKind} is not null) and (${t.status} = 'anulada' or (${t.voidedBy} is null and ${t.voidNote} is null))`,
    ),
    check('sale_void_kind_check', sql`${t.voidKind} in ('anulada', 'rehecha')`),
    check('sale_void_note_check', sql`char_length(${t.voidNote}) between 1 and 280`),
    check('sale_replaced_check', sql`${t.replacedBy} is null or (${t.voidKind} = 'rehecha' and ${t.replacedBy} <> ${t.id})`),
    check('sale_pedido_check', sql`${t.reformerId} is null or ${t.classId} is not null`),
    check('sale_terms_check', sql`${t.channel} <> 'en_linea' or ${t.termsVersion} is not null`),
  ],
);

/** El renglón de una venta (spec §3.2): la copia del tipo al venderse y, al entregarse, su paquete. */
export const saleLine = pgTable(
  'sale_line',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    saleId: uuid('sale_id')
      .notNull()
      .references(() => sale.id, { onDelete: 'restrict' }),
    position: integer('position').notNull(),
    kind: text('kind', { enum: LINE_KINDS }).notNull(),
    packageTypeId: uuid('package_type_id')
      .notNull()
      .references(() => packageType.id, { onDelete: 'restrict' }),
    name: text('name').notNull(),
    /** Vacío = ilimitado. */
    classes: integer('classes'),
    validityDays: integer('validity_days').notNull(),
    isTrial: boolean('is_trial').notNull(),
    listPriceCents: integer('list_price_cents').notNull(),
    discountCents: integer('discount_cents').notNull(),
    totalCents: integer('total_cents').notNull(),
    /** Dado sin cobrar: su descuento es su precio de lista (M1). */
    cortesia: boolean('cortesia').notNull().default(false),
    /** El paquete que se dio: uno por renglón, una sola vez, al entregarse. */
    packageId: uuid('package_id')
      .unique()
      .references(() => studentPackage.id, { onDelete: 'restrict' }),
    /** Por qué no se pudo entregar un renglón ya pagado (B5). Una sola vez. */
    deliveryIssue: text('delivery_issue'),
  },
  (t) => [
    uniqueIndex('sale_line_sale_position_idx').on(t.saleId, t.position),
    check('sale_line_position_check', sql`${t.position} >= 1`),
    check('sale_line_kind_check', sql`${t.kind} in ('paquete', 'regalo')`),
    check(
      'sale_line_amounts_check',
      sql`${t.discountCents} >= 0 and ${t.discountCents} <= ${t.listPriceCents} and ${t.totalCents} = ${t.listPriceCents} - ${t.discountCents}`,
    ),
    check('sale_line_cortesia_check', sql`not ${t.cortesia} or (${t.discountCents} = ${t.listPriceCents} and ${t.totalCents} = 0)`),
    check('sale_line_regalo_check', sql`${t.kind} <> 'regalo' or ${t.packageId} is null`),
    check(
      'sale_line_delivery_check',
      sql`${t.deliveryIssue} is null or (char_length(${t.deliveryIssue}) between 1 and 140 and ${t.packageId} is null)`,
    ),
  ],
);

/** El pago (spec §3.3). Los de caja y los traspasos nacen `pagado`; uno en línea nace `pendiente`. */
export const payment = pgTable(
  'payment',
  {
    /** También es la clave que impide cobrar dos veces en la pasarela. */
    id: uuid('id').primaryKey().defaultRandom(),
    saleId: uuid('sale_id')
      .notNull()
      .references(() => sale.id, { onDelete: 'restrict' }),
    method: text('method', { enum: PAYMENT_METHODS }).notNull(),
    amountCents: integer('amount_cents').notNull(),
    status: text('status', { enum: PAYMENT_STATUSES }).notNull(),
    provider: text('provider', { enum: PROVIDERS }),
    providerRef: text('provider_ref'),
    detail: jsonb('detail').$type<PaymentDetail>(),
    /** Uno de los seis motivos; cambia mientras el pago no esté pagado (spec 3b §13). */
    failureCode: text('failure_code', { enum: MOTIVOS_RECHAZO }),
    /**
     * Lo último que dijo la pasarela de este pago mientras no está pagado (spec 3b §4 y §13): `en_proceso` (lo verifica su
     * banco), `rechazado` (el último intento no pasó y el cobro sigue vivo), `no_pagado`, `sin_respuesta`. Lo cuida el `IF`
     * de `payment_inmutable()`: con el pago pagado ya no cambia.
     */
    gatewayState: text('gateway_state', { enum: GATEWAY_STATES }),
    /** La última vez que se le preguntó a la pasarela (como mucho una vez cada 10 s por compra, spec 3b §4). */
    checkedAt: ts('checked_at'),
    /** Pago de más (B2): se anota una vez, en el UPDATE que lo pasa a `pagado`. */
    excess: boolean('excess').notNull().default(false),
    fromPaymentId: uuid('from_payment_id').references((): AnyPgColumn => payment.id, { onDelete: 'restrict' }),
    originPaymentId: uuid('origin_payment_id').references((): AnyPgColumn => payment.id, { onDelete: 'restrict' }),
    correctionId: uuid('correction_id'),
    registeredBy: text('registered_by'),
    createdAt: ts('created_at').notNull(),
    paidAt: ts('paid_at'),
    closedAt: ts('closed_at'),
  },
  (t) => [
    index('payment_sale_idx').on(t.saleId),
    uniqueIndex('payment_pendiente_idx').on(t.saleId).where(sql`${t.status} = 'pendiente'`),
    uniqueIndex('payment_provider_ref_idx').on(t.provider, t.providerRef),
    index('payment_from_idx').on(t.fromPaymentId),
    index('payment_origin_idx').on(t.originPaymentId),
    check('payment_method_check', sql`${t.method} in ('efectivo', 'terminal', 'transferencia', 'en_linea', 'spei', 'traspaso')`),
    check('payment_status_check', sql`${t.status} in ('pendiente', 'pagado', 'fallido', 'vencido', 'anulado')`),
    check('payment_provider_name_check', sql`${t.provider} in ('simulado', 'conekta', 'stripe')`),
    check('payment_failure_code_check', sql`${t.failureCode} in ('fondos', 'datos', 'vencida', 'verificacion', 'banco', 'tecnico')`),
    check('payment_gateway_state_check', sql`${t.gatewayState} in ('en_proceso', 'rechazado', 'no_pagado', 'sin_respuesta')`),
    check('payment_amount_check', sql`${t.amountCents} > 0`),
    check(
      'payment_provider_check',
      sql`case when ${t.method} in ('en_linea', 'spei') then ${t.provider} is not null and (${t.status} <> 'pagado' or ${t.providerRef} is not null) else ${t.provider} is null and ${t.providerRef} is null end`,
    ),
    check('payment_caja_check', sql`${t.method} in ('en_linea', 'spei') or ${t.status} in ('pagado', 'anulado')`),
    check('payment_anulado_check', sql`${t.status} <> 'anulado' or ${t.method} in ('efectivo', 'terminal', 'transferencia')`),
    check('payment_excess_check', sql`not ${t.excess} or (${t.method} in ('en_linea', 'spei') and ${t.status} = 'pagado')`),
    check('payment_paid_check', sql`${t.status} not in ('pagado', 'anulado') or ${t.paidAt} is not null`),
    check(
      'payment_traspaso_check',
      sql`(${t.method} = 'traspaso') = (${t.fromPaymentId} is not null) and (${t.method} = 'traspaso') = (${t.originPaymentId} is not null)`,
    ),
  ],
);

/** El reembolso (spec §3.4; la operación es del 3d). */
export const refund = pgTable(
  'refund',
  {
    /** La clave que impide devolver dos veces en la pasarela. */
    id: uuid('id').primaryKey().defaultRandom(),
    saleId: uuid('sale_id')
      .notNull()
      .references(() => sale.id, { onDelete: 'restrict' }),
    saleLineId: uuid('sale_line_id').references(() => saleLine.id, { onDelete: 'restrict' }),
    /** A la pasarela: contra qué pago en línea o SPEI (de su venta o el origen de uno de sus traspasos, I3). */
    paymentId: uuid('payment_id').references(() => payment.id, { onDelete: 'restrict' }),
    method: text('method', { enum: REFUND_METHODS }).notNull(),
    amountCents: integer('amount_cents').notNull(),
    status: text('status', { enum: REFUND_STATUSES }).notNull(),
    provider: text('provider', { enum: PROVIDERS }),
    providerRef: text('provider_ref'),
    failureCode: text('failure_code'),
    classesEffect: text('classes_effect', { enum: CLASSES_EFFECTS }).notNull(),
    classesRemoved: integer('classes_removed').notNull().default(0),
    retryOf: uuid('retry_of').references((): AnyPgColumn => refund.id, { onDelete: 'restrict' }),
    note: text('note').notNull(),
    createdBy: text('created_by'),
    createdAt: ts('created_at').notNull(),
    doneAt: ts('done_at'),
  },
  (t) => [
    index('refund_sale_idx').on(t.saleId),
    index('refund_payment_idx').on(t.paymentId),
    index('refund_status_idx').on(t.status, t.createdAt),
    uniqueIndex('refund_provider_ref_idx').on(t.provider, t.providerRef),
    check('refund_method_check', sql`${t.method} in ('efectivo', 'terminal', 'transferencia', 'pasarela')`),
    check('refund_status_check', sql`${t.status} in ('pendiente', 'hecho', 'fallido')`),
    check('refund_provider_name_check', sql`${t.provider} in ('simulado', 'conekta', 'stripe')`),
    check('refund_classes_effect_check', sql`${t.classesEffect} in ('quitar_paquete', 'quitar_clases', 'dejar')`),
    check('refund_amount_check', sql`${t.amountCents} > 0`),
    check(
      'refund_pasarela_check',
      sql`case when ${t.method} = 'pasarela' then ${t.paymentId} is not null and ${t.provider} is not null else ${t.paymentId} is null and ${t.provider} is null and ${t.providerRef} is null end`,
    ),
    check('refund_caja_check', sql`${t.method} = 'pasarela' or ${t.status} = 'hecho'`),
    check('refund_done_check', sql`${t.status} <> 'hecho' or ${t.doneAt} is not null`),
    check('refund_classes_check', sql`${t.classesRemoved} >= 0 and (${t.classesRemoved} > 0) = (${t.classesEffect} = 'quitar_clases')`),
    check('refund_retry_check', sql`${t.retryOf} is null or (${t.classesEffect} = 'dejar' and ${t.retryOf} <> ${t.id})`),
    check('refund_note_check', sql`char_length(${t.note}) between 1 and 280`),
  ],
);

/** El corte (spec §3.6; la operación es del 3d). No se edita. */
export const cashCut = pgTable(
  'cash_cut',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    number: integer('number').notNull(),
    kind: text('kind', { enum: CUT_KINDS }).notNull(),
    openingFloatCents: integer('opening_float_cents').notNull(),
    floatLeftCents: integer('float_left_cents').notNull(),
    note: text('note'),
    createdBy: text('created_by'),
    createdAt: ts('created_at').notNull(),
  },
  (t) => [
    uniqueIndex('cash_cut_number_idx').on(t.number),
    check('cash_cut_number_check', sql`${t.number} >= 1`),
    check('cash_cut_kind_check', sql`${t.kind} in ('arranque', 'corte')`),
    check('cash_cut_float_check', sql`${t.openingFloatCents} >= 0 and ${t.floatLeftCents} >= 0`),
    check('cash_cut_arranque_check', sql`${t.kind} <> 'arranque' or ${t.floatLeftCents} = 0`),
    check('cash_cut_note_check', sql`char_length(${t.note}) between 1 and 280`),
  ],
);

/** Una forma de caja de un corte. En un arranque, lo contado es lo esperado aunque salga negativo. */
export const cashCutLine = pgTable(
  'cash_cut_line',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    cutId: uuid('cut_id')
      .notNull()
      .references(() => cashCut.id, { onDelete: 'restrict' }),
    method: text('method', { enum: CAJA_METHODS }).notNull(),
    expectedCents: integer('expected_cents').notNull(),
    countedCents: integer('counted_cents'),
    differenceCents: integer('difference_cents'),
  },
  (t) => [
    uniqueIndex('cash_cut_line_cut_method_idx').on(t.cutId, t.method),
    check('cash_cut_line_method_check', sql`${t.method} in ('efectivo', 'terminal', 'transferencia')`),
    check(
      'cash_cut_line_difference_check',
      sql`case when ${t.countedCents} is null then ${t.differenceCents} is null else ${t.differenceCents} = ${t.countedCents} - ${t.expectedCents} end`,
    ),
  ],
);

/** Lo único que suma el corte (spec §3.5). Un pago en línea no crea movimiento de caja. */
export const cashMovement = pgTable(
  'cash_movement',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    kind: text('kind', { enum: CASH_KINDS }).notNull(),
    method: text('method', { enum: CAJA_METHODS }).notNull(),
    /** Con signo: + en cobro y entrada; − en cobro_anulado, devolución y retiro. */
    amountCents: integer('amount_cents').notNull(),
    paymentId: uuid('payment_id').references(() => payment.id, { onDelete: 'restrict' }),
    refundId: uuid('refund_id').references(() => refund.id, { onDelete: 'restrict' }),
    saleId: uuid('sale_id').references(() => sale.id, { onDelete: 'restrict' }),
    note: text('note'),
    /** Vacío hasta que un corte lo toma; se llena una sola vez. */
    cutId: uuid('cut_id').references(() => cashCut.id, { onDelete: 'restrict' }),
    createdBy: text('created_by'),
    createdAt: ts('created_at').notNull(),
  },
  (t) => [
    index('cash_movement_cut_idx').on(t.cutId),
    index('cash_movement_created_idx').on(t.createdAt),
    index('cash_movement_sin_corte_idx').on(t.createdAt).where(sql`${t.cutId} is null`),
    uniqueIndex('cash_movement_pago_idx').on(t.paymentId, t.kind).where(sql`${t.kind} in ('cobro', 'cobro_anulado')`),
    uniqueIndex('cash_movement_reembolso_idx').on(t.refundId).where(sql`${t.kind} = 'devolucion'`),
    check('cash_movement_kind_check', sql`${t.kind} in ('cobro', 'cobro_anulado', 'devolucion', 'entrada', 'retiro')`),
    check('cash_movement_method_check', sql`${t.method} in ('efectivo', 'terminal', 'transferencia')`),
    check('cash_movement_amount_check', sql`case when ${t.kind} in ('cobro', 'entrada') then ${t.amountCents} > 0 else ${t.amountCents} < 0 end`),
    check(
      'cash_movement_links_check',
      sql`case when ${t.kind} in ('cobro', 'cobro_anulado') then ${t.paymentId} is not null and ${t.refundId} is null and ${t.saleId} is not null when ${t.kind} = 'devolucion' then ${t.refundId} is not null and ${t.paymentId} is null and ${t.saleId} is not null else ${t.paymentId} is null and ${t.refundId} is null and ${t.saleId} is null end`,
    ),
    check('cash_movement_entrada_check', sql`${t.kind} not in ('entrada', 'retiro') or (${t.method} = 'efectivo' and ${t.note} is not null)`),
    check('cash_movement_note_check', sql`char_length(${t.note}) between 1 and 280`),
  ],
);

/** El recibo (spec §3.7 y §10). El `snapshot` se lee siempre con `reciboSnapshotSchema` (B1). */
export const receipt = pgTable(
  'receipt',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    kind: text('kind', { enum: RECEIPT_KINDS }).notNull(),
    /** Copia del ajuste al emitirse. */
    prefix: text('prefix').notNull(),
    number: integer('number').notNull(),
    saleId: uuid('sale_id').references(() => sale.id, { onDelete: 'restrict' }),
    refundId: uuid('refund_id').references(() => refund.id, { onDelete: 'restrict' }),
    issuedAt: ts('issued_at').notNull(),
    snapshot: jsonb('snapshot').$type<unknown>().notNull(),
    status: text('status', { enum: RECEIPT_STATUSES }).notNull().default('vigente'),
    replacedBy: uuid('replaced_by').references((): AnyPgColumn => receipt.id, { onDelete: 'restrict' }),
    /** El correo del recibo (spec 3b §8): cuándo se mandó (de vacío a lleno, una vez), cuántas veces falló y cuándo se reintenta. */
    emailedAt: ts('emailed_at'),
    emailAttempts: integer('email_attempts').notNull().default(0),
    emailNextTryAt: ts('email_next_try_at'),
  },
  (t) => [
    uniqueIndex('receipt_kind_number_idx').on(t.kind, t.number),
    index('receipt_sale_idx').on(t.saleId),
    index('receipt_refund_idx').on(t.refundId),
    check('receipt_kind_check', sql`${t.kind} in ('pago', 'devolucion')`),
    check('receipt_status_check', sql`${t.status} in ('vigente', 'sustituido', 'cancelado')`),
    check('receipt_number_check', sql`${t.number} >= 1`),
    check(
      'receipt_owner_check',
      sql`(${t.kind} = 'pago' and ${t.saleId} is not null and ${t.refundId} is null) or (${t.kind} = 'devolucion' and ${t.refundId} is not null and ${t.saleId} is not null)`,
    ),
    check(
      'receipt_replaced_check',
      sql`(${t.status} = 'sustituido') = (${t.replacedBy} is not null) and (${t.replacedBy} is null or ${t.replacedBy} <> ${t.id})`,
    ),
    check('receipt_email_attempts_check', sql`${t.emailAttempts} between 0 and 4`),
  ],
);

/** El siguiente folio de cada tipo. Solo avanza de uno en uno (A2). */
export const folioCounter = pgTable(
  'folio_counter',
  {
    kind: text('kind', { enum: RECEIPT_KINDS }).primaryKey(),
    nextNumber: integer('next_number').notNull(),
  },
  (t) => [
    check('folio_counter_kind_check', sql`${t.kind} in ('pago', 'devolucion')`),
    check('folio_counter_next_check', sql`${t.nextNumber} >= 1`),
  ],
);

/** Los avisos de la pasarela (spec §3.8). Uno por (`provider`, `event_id`): un aviso no se aplica dos veces. */
export const gatewayEvent = pgTable(
  'gateway_event',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    provider: text('provider', { enum: PROVIDERS }).notNull(),
    eventId: text('event_id').notNull(),
    type: text('type', { enum: EVENT_TYPES }).notNull(),
    /** Sin datos de tarjeta. */
    raw: jsonb('raw').$type<unknown>().notNull(),
    receivedAt: ts('received_at').notNull(),
    processedAt: ts('processed_at'),
    result: text('result', { enum: EVENT_RESULTS }),
    paymentId: uuid('payment_id').references(() => payment.id, { onDelete: 'restrict' }),
    refundId: uuid('refund_id').references(() => refund.id, { onDelete: 'restrict' }),
    note: text('note'),
    attempts: integer('attempts').notNull().default(0),
    nextTryAt: ts('next_try_at'),
  },
  (t) => [
    uniqueIndex('gateway_event_provider_event_idx').on(t.provider, t.eventId),
    index('gateway_event_sin_aplicar_idx').on(t.receivedAt).where(sql`${t.processedAt} is null`),
    check('gateway_event_provider_check', sql`${t.provider} in ('simulado', 'conekta', 'stripe')`),
    check(
      'gateway_event_type_check',
      sql`${t.type} in ('cobro.pagado', 'cobro.fallido', 'cobro.rechazado', 'cobro.en_proceso', 'cobro.vencido', 'reembolso.hecho', 'reembolso.fallido', 'reembolso.externo', 'contracargo', 'reembolso.revertido', 'spei.recibido', 'otro')`,
    ),
    check('gateway_event_result_check', sql`${t.result} in ('aplicado', 'ignorado', 'no_cuadra', 'error')`),
    check('gateway_event_attempts_check', sql`${t.attempts} >= 0`),
    check(
      'gateway_event_processed_check',
      sql`(${t.processedAt} is null or ${t.result} is not null) and (${t.result} is null or ${t.result} = 'error' or ${t.processedAt} is not null)`,
    ),
  ],
);

/** «Por revisar» (spec §3.8 y §7): una fila por causa; nace en la misma transacción que su causa. */
export const moneyReview = pgTable(
  'money_review',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    kind: text('kind', { enum: REVIEW_KINDS }).notNull(),
    /** El id de lo que la causó (la columna de su causa según `kind`, CHECK): con él, un único parcial evita repetirla. */
    causeId: uuid('cause_id').notNull(),
    gatewayEventId: uuid('gateway_event_id').references(() => gatewayEvent.id, { onDelete: 'restrict' }),
    saleId: uuid('sale_id').references(() => sale.id, { onDelete: 'restrict' }),
    saleLineId: uuid('sale_line_id').references(() => saleLine.id, { onDelete: 'restrict' }),
    paymentId: uuid('payment_id').references(() => payment.id, { onDelete: 'restrict' }),
    refundId: uuid('refund_id').references(() => refund.id, { onDelete: 'restrict' }),
    /**
     * La única hora del dinero que pone la base: `aRevisarTx` (E1a) da de alta sin hora, y el orden de «Por revisar»
     * (E1b) es el de llegada; con el `now` de cada servicio, las altas de una prueba empatarían.
     */
    createdAt: ts('created_at').notNull().defaultNow(),
    reviewedBy: text('reviewed_by'),
    reviewedAt: ts('reviewed_at'),
    reviewNote: text('review_note'),
  },
  (t) => [
    uniqueIndex('money_review_abierta_idx').on(t.kind, t.causeId).where(sql`${t.reviewedAt} is null`),
    index('money_review_created_idx').on(t.createdAt),
    check(
      'money_review_kind_check',
      sql`${t.kind} in ('aviso_no_cuadra', 'aviso_error', 'pago_de_mas', 'sin_entregar', 'reembolso_fallido', 'reembolso_sin_respuesta')`,
    ),
    check(
      'money_review_cause_check',
      sql`coalesce(case when ${t.kind} in ('aviso_no_cuadra', 'aviso_error') then ${t.causeId} = ${t.gatewayEventId} when ${t.kind} = 'pago_de_mas' then ${t.causeId} = ${t.paymentId} and ${t.saleId} is not null when ${t.kind} = 'sin_entregar' then ${t.causeId} = ${t.saleLineId} and ${t.saleId} is not null else ${t.causeId} = ${t.refundId} and ${t.saleId} is not null end, false)`,
    ),
    check(
      'money_review_reviewed_check',
      sql`(${t.reviewedAt} is null) = (${t.reviewedBy} is null) and (${t.reviewedAt} is null) = (${t.reviewNote} is null)`,
    ),
    check('money_review_note_check', sql`char_length(${t.reviewNote}) between 1 and 280`),
  ],
);

/**
 * La tabla chica del conductor simulado (spec §3.8; C2). En producción queda vacía. Sin llaves (plan del 3a, Ajustes P3): la pasarela
 * es «de fuera». Se edita y se borra libremente: no lleva disparadores.
 */
export const simulatedCharge = pgTable(
  'simulated_charge',
  {
    ref: text('ref').primaryKey(),
    kind: text('kind', { enum: SIMULATED_KINDS }).notNull(),
    /** El pago cobrado (en un reembolso, el del pago que devuelve). */
    paymentId: uuid('payment_id').notNull(),
    refundId: uuid('refund_id'),
    amountCents: integer('amount_cents').notNull(),
    status: text('status', { enum: SIMULATED_STATUSES }).notNull(),
    /** Lo que el simulado recuerda: el motivo del último rechazo, la hora del cobro, si está en proceso o mudo (P8). */
    extra: jsonb('extra').$type<SimulatedExtra>().notNull().default({}),
    createdAt: ts('created_at').notNull().defaultNow(),
    updatedAt: ts('updated_at').notNull().defaultNow(),
  },
  (t) => [
    index('simulated_charge_payment_idx').on(t.paymentId),
    check('simulated_charge_kind_check', sql`${t.kind} in ('cobro', 'reembolso')`),
    check(
      'simulated_charge_status_check',
      sql`case when ${t.kind} = 'cobro' then ${t.status} in ('pendiente', 'en_proceso', 'pagado', 'fallido', 'vencido') else ${t.status} in ('pendiente', 'hecho', 'fallido') end`,
    ),
    check('simulated_charge_amount_check', sql`${t.amountCents} > 0`),
  ],
);

/**
 * El lugar apartado mientras la alumna paga (spec 3b §5). Uno por alumna y uno por reformer de cada clase mientras siga
 * `apartado` (los dos únicos parciales). Todo cambio va con su clase bloqueada (`src/lib/compra/lugar.ts`). Lo cuida
 * `payment_hold_inmutable()`: el estado solo sale de `apartado`, su cierre se anota una vez y el reformer solo cambia
 * mientras sigue apartado (un reformer que sale de uso, spec 3b §5.7), con el que tenía y por qué en el mismo UPDATE (T13).
 * No se borra.
 */
export const paymentHold = pgTable(
  'payment_hold',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    classId: uuid('class_id')
      .notNull()
      .references(() => classSession.id, { onDelete: 'restrict' }),
    reformerId: uuid('reformer_id')
      .notNull()
      .references(() => reformer.id, { onDelete: 'restrict' }),
    studentId: text('student_id')
      .notNull()
      .references(() => student.id, { onDelete: 'restrict' }),
    saleId: uuid('sale_id')
      .notNull()
      .references(() => sale.id, { onDelete: 'restrict' }),
    /** El menor entre su primera vez en esa clase + `minutosApartado` y el cierre de la reserva (`venceLugar`, spec 3b §5.3). */
    expiresAt: ts('expires_at').notNull(),
    /**
     * La hora de la clase que ella vio y aceptó al apartar (la de la clase en ese momento; al pasar a otra compra, la misma).
     * Si al pagar la clase ya empieza a otra hora, no se reserva (spec 3b §5.7; Fable 2 de F1). No cambia.
     */
    classStartsAt: ts('class_starts_at').notNull(),
    status: text('status', { enum: HOLD_STATUSES }).notNull(),
    /** Vacío mientras esté `apartado` y si quedó `usado`. */
    closeReason: text('close_reason', { enum: HOLD_CLOSE_REASONS }),
    /** La reserva en que se volvió, solo si quedó `usado`. */
    bookingId: uuid('booking_id').references(() => booking.id, { onDelete: 'restrict' }),
    createdAt: ts('created_at').notNull(),
    closedAt: ts('closed_at'),
    /**
     * El último cambio de reformer que ella no pidió (T13; O2 «Tu lugar cambió: el Reformer 3 salió de uso.»): el que tenía
     * antes y por qué. Los escribe solo `sacarReformerEnTx` al pasar el lugar a otro libre; si se mueve dos veces, guarda el
     * último. Vacíos al apartar y cuando ella elige otro reformer (`pasarLugarTx` con otro, lugar nuevo); con el mismo, el
     * lugar nuevo los copia. Van juntos (`payment_hold_reformer_antes_check`), el de antes nunca es el que tiene
     * (`payment_hold_reformer_distinto_check`) y ningún UPDATE cambia el reformer sin anotarlos (`payment_hold_inmutable()`).
     */
    reformerAntesId: uuid('reformer_antes_id').references(() => reformer.id, { onDelete: 'restrict' }),
    reformerCambio: text('reformer_cambio', { enum: HOLD_REFORMER_CAMBIOS }),
  },
  (t) => [
    uniqueIndex('payment_hold_lugar_idx').on(t.classId, t.reformerId).where(sql`${t.status} = 'apartado'`),
    uniqueIndex('payment_hold_alumna_idx').on(t.studentId).where(sql`${t.status} = 'apartado'`),
    index('payment_hold_sale_idx').on(t.saleId),
    index('payment_hold_class_idx').on(t.classId, t.status),
    index('payment_hold_vence_idx').on(t.expiresAt).where(sql`${t.status} = 'apartado'`),
    check('payment_hold_status_check', sql`${t.status} in ('apartado', 'usado', 'vencido', 'soltado')`),
    check(
      'payment_hold_close_reason_check',
      sql`${t.closeReason} in ('tiempo', 'clase_cancelada', 'clase_movida', 'reformer_fuera', 'reservo_aparte', 'otra_compra', 'venta_en_caja')`,
    ),
    check('payment_hold_reformer_cambio_check', sql`${t.reformerCambio} in ('fuera', 'cedido')`),
    check('payment_hold_reformer_antes_check', sql`(${t.reformerAntesId} is null) = (${t.reformerCambio} is null)`),
    check('payment_hold_reformer_distinto_check', sql`${t.reformerAntesId} <> ${t.reformerId}`),
    check(
      'payment_hold_estado_check',
      sql`case ${t.status} when 'apartado' then ${t.closedAt} is null and ${t.closeReason} is null and ${t.bookingId} is null when 'usado' then ${t.closedAt} is not null and ${t.bookingId} is not null and ${t.closeReason} is null when 'vencido' then ${t.closedAt} is not null and ${t.closeReason} = 'tiempo' and ${t.bookingId} is null else ${t.closedAt} is not null and ${t.closeReason} is not null and ${t.closeReason} <> 'tiempo' and ${t.bookingId} is null end`,
    ),
  ],
);

/**
 * Cada rechazo de un pago en línea (spec 3b §11.7): cuenta para el tope de 5 por hora (`TOPE_RECHAZOS_HORA`). Solo de
 * agregar: no se edita ni se borra. `gateway_event_id`, el aviso de donde salió (único); vacío si salió de una consulta.
 * `attempt_ref` (F1, caso 43): el intento rechazado (el cargo de la pasarela), único con su pago, para que un rechazo
 * cuente una vez lo vea primero la consulta o el aviso, en cualquier orden. Un pago puede tener varios rechazos (el
 * checkout de Conekta trae `max_failed_retries`, investigación renglón 4), así que el pago solo no basta. Vacío si el
 * aviso no dice su intento (entonces lo separa solo `gateway_event_id`); `'consulta'` si la consulta no lo dice.
 */
export const paymentAttempt = pgTable(
  'payment_attempt',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    paymentId: uuid('payment_id')
      .notNull()
      .references(() => payment.id, { onDelete: 'restrict' }),
    studentId: text('student_id')
      .notNull()
      .references(() => student.id, { onDelete: 'restrict' }),
    failureCode: text('failure_code', { enum: MOTIVOS_RECHAZO }).notNull(),
    gatewayEventId: uuid('gateway_event_id').references(() => gatewayEvent.id, { onDelete: 'restrict' }),
    attemptRef: text('attempt_ref'),
    createdAt: ts('created_at').notNull(),
  },
  (t) => [
    uniqueIndex('payment_attempt_gateway_event_idx').on(t.gatewayEventId),
    uniqueIndex('payment_attempt_ref_idx').on(t.paymentId, t.attemptRef),
    index('payment_attempt_student_created_idx').on(t.studentId, t.createdAt),
    check('payment_attempt_failure_code_check', sql`${t.failureCode} in ('fondos', 'datos', 'vencida', 'verificacion', 'banco', 'tecnico')`),
  ],
);

/**
 * Las cortesías que la alumna ya vio (0028; la hoja «Te regalamos clases», primera crítica de la alumna, G1). Desde el 3a
 * se ligan a `sale`: las ventas del 2 se copian con su mismo id (A3). La llave nueva la escribe A4 al final de la
 * migración; mientras tanto la revisa `cortesia_vista_de_su_venta()`. Es solo de agregar (sus disparadores de la 0028);
 * marcarla otra vez choca con la llave (se agrega con «on conflict do nothing»). `seen_at` sin default: lo pone el
 * servicio con su `now`. Sin cascada.
 */
export const cortesiaVista = pgTable('cortesia_vista', {
  saleId: uuid('sale_id')
    .primaryKey()
    .references(() => sale.id, { onDelete: 'restrict' }),
  studentId: text('student_id')
    .notNull()
    .references(() => student.id, { onDelete: 'restrict' }),
  seenAt: ts('seen_at').notNull(),
});

/**
 * «¿Cuadra el día?» (3c, D3): la marca de Gerencia sobre un movimiento de caja. No es dinero: quitarla borra la fila.
 * Quién, sin llave, como el dinero.
 */
export const cashMovementCheck = pgTable('cash_movement_check', {
  movementId: uuid('movement_id')
    .primaryKey()
    .references(() => cashMovement.id, { onDelete: 'restrict' }),
  checkedBy: text('checked_by').notNull(),
  checkedAt: ts('checked_at').notNull(),
});

/**
 * Cada vez que el equipo manda un recibo desde caja (3c, D18). `id` es el `envioId` de la pantalla, sin valor por omisión:
 * el mismo envío repetido no manda dos. `receipt.emailed_at` sigue siendo solo del correo automático en línea.
 */
export const receiptEmail = pgTable(
  'receipt_email',
  {
    id: uuid('id').primaryKey(),
    receiptId: uuid('receipt_id')
      .notNull()
      .references(() => receipt.id, { onDelete: 'restrict' }),
    toEmail: text('to_email').notNull(),
    sentBy: text('sent_by').notNull(),
    createdAt: ts('created_at').notNull(),
    sentAt: ts('sent_at'),
    error: text('error'),
  },
  (t) => [
    index('receipt_email_receipt_idx').on(t.receiptId, t.createdAt),
    check('receipt_email_to_check', sql`char_length(${t.toEmail}) between 3 and 254`),
    check('receipt_email_error_check', sql`${t.error} is null or (${t.sentAt} is null and char_length(${t.error}) between 1 and 280)`),
  ],
);

/** Las ventas de caja que la alumna ya vio en su hoja de una sola vez (3c, D17). Como `cortesia_vista`: solo de agregar. */
export const ventaVista = pgTable('venta_vista', {
  saleId: uuid('sale_id')
    .primaryKey()
    .references(() => sale.id, { onDelete: 'restrict' }),
  studentId: text('student_id')
    .notNull()
    .references(() => student.id, { onDelete: 'restrict' }),
  seenAt: ts('seen_at').notNull(),
});
