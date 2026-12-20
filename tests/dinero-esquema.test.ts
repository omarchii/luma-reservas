import { randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Db, Tx } from '@/db';
import {
  CAJA_METHODS,
  CASH_KINDS,
  CLASSES_EFFECTS,
  CUT_KINDS,
  EVENT_RESULTS,
  EVENT_TYPES,
  LINE_KINDS,
  MOTIVOS_RECHAZO,
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
  PROVIDERS,
  RECEIPT_KINDS,
  RECEIPT_STATUSES,
  REFUND_METHODS,
  REFUND_STATUSES,
  REVIEW_KINDS,
  SALE_CHANNELS,
  SALE_STATUSES,
  SIMULATED_KINDS,
  VOID_KINDS,
  cashCut,
  cashCutLine,
  cashMovement,
  folioCounter,
  gatewayEvent,
  moneyReview,
  payment,
  receipt,
  refund,
  sale,
  saleLine,
  simulatedCharge,
  studentPackage,
} from '@/db/schema';
import { grantPackage } from '@/lib/booking/packages';
import { SISTEMA, at, makeStudent, makeStudio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { AHORA, intento, mensajeDe, pagoDePrueba, tipoId, ventaDePrueba } from './helpers/dinero-filas';

/*
 * El esquema del dinero (spec §3, A1): las listas de los CHECK dicen lo mismo que sus constantes; cada CHECK y cada único
 * frena lo suyo (cada caso rompe una sola regla: Postgres revisa los CHECK por orden alfabético y diría otro nombre); las
 * columnas de quién y las del simulado no llevan llave. Todo en una transacción que se deshace (`intento`).
 */

let db: Db;
let ana: string;
let tipo: string;
let pkg: string;

beforeAll(async () => {
  db = await createTestDb({ compartida: true });
  await makeStudio(db);
  ana = await makeStudent(db, 'Ana');
  tipo = await tipoId(db, '12');
  pkg = await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, at('2026-12-20', '10:00'));
});

const LISTAS: [string, readonly string[]][] = [
  ['sale_channel_check', SALE_CHANNELS],
  ['sale_status_check', SALE_STATUSES],
  ['sale_void_kind_check', VOID_KINDS],
  ['sale_line_kind_check', LINE_KINDS],
  ['payment_method_check', PAYMENT_METHODS],
  ['payment_status_check', PAYMENT_STATUSES],
  ['payment_provider_name_check', PROVIDERS],
  ['payment_failure_code_check', MOTIVOS_RECHAZO],
  ['refund_method_check', REFUND_METHODS],
  ['refund_status_check', REFUND_STATUSES],
  ['refund_provider_name_check', PROVIDERS],
  ['refund_classes_effect_check', CLASSES_EFFECTS],
  ['cash_movement_kind_check', CASH_KINDS],
  ['cash_movement_method_check', CAJA_METHODS],
  ['cash_cut_kind_check', CUT_KINDS],
  ['cash_cut_line_method_check', CAJA_METHODS],
  ['receipt_kind_check', RECEIPT_KINDS],
  ['receipt_status_check', RECEIPT_STATUSES],
  ['folio_counter_kind_check', RECEIPT_KINDS],
  ['gateway_event_provider_check', PROVIDERS],
  ['gateway_event_type_check', EVENT_TYPES],
  ['gateway_event_result_check', EVENT_RESULTS],
  ['money_review_kind_check', REVIEW_KINDS],
  ['simulated_charge_kind_check', SIMULATED_KINDS],
  ['student_package_origin_check', ['script', 'recepcion', 'venta', 'regalo']],
];

type Mundo = { venta: string; renglon: string; pago: string; abierta: string; corte: string };

/** Lo válido sobre lo que se prueba: una venta de caja pagada con su pago, una en línea abierta y un corte. */
async function mundo(tx: Tx): Promise<Mundo> {
  const v = await ventaDePrueba(tx, { studentId: ana, typeId: tipo });
  const pago = await pagoDePrueba(tx, { saleId: v.saleId, amountCents: 210000 });
  const z = await ventaDePrueba(tx, { studentId: ana, typeId: tipo, status: 'abierta' });
  const [c] = await tx
    .insert(cashCut)
    .values({ number: 5001, kind: 'corte', openingFloatCents: 0, floatLeftCents: 0, createdAt: AHORA })
    .returning({ id: cashCut.id });
  return { venta: v.saleId, renglon: v.lineId, pago, abierta: z.saleId, corte: c.id };
}

const fVenta = (o: Partial<typeof sale.$inferInsert> = {}): typeof sale.$inferInsert => ({
  id: randomUUID(),
  studentId: ana,
  channel: 'caja',
  status: 'pagada',
  listTotalCents: 210000,
  discountCents: 0,
  totalCents: 210000,
  createdAt: AHORA,
  paidAt: AHORA,
  // Una venta en línea lleva la versión de los Términos (3b, G1); en caja queda vacía y la regla no aplica.
  termsVersion: o.channel === 'en_linea' ? 'prueba' : null,
  ...o,
});
const fRenglon = (saleId: string, o: Partial<typeof saleLine.$inferInsert> = {}): typeof saleLine.$inferInsert => ({
  saleId,
  position: 2,
  kind: 'paquete',
  packageTypeId: tipo,
  name: '12 clases',
  classes: 12,
  validityDays: 30,
  isTrial: false,
  listPriceCents: 210000,
  discountCents: 0,
  totalCents: 210000,
  ...o,
});
const fPago = (saleId: string, o: Partial<typeof payment.$inferInsert> = {}): typeof payment.$inferInsert => ({
  saleId,
  method: 'efectivo',
  amountCents: 1000,
  status: 'pagado',
  createdAt: AHORA,
  paidAt: AHORA,
  ...o,
});
const fReembolso = (saleId: string, o: Partial<typeof refund.$inferInsert> = {}): typeof refund.$inferInsert => ({
  saleId,
  method: 'efectivo',
  amountCents: 1000,
  status: 'hecho',
  classesEffect: 'dejar',
  note: 'Prueba',
  createdAt: AHORA,
  doneAt: AHORA,
  ...o,
});
const fMovimiento = (o: Partial<typeof cashMovement.$inferInsert> = {}): typeof cashMovement.$inferInsert => ({
  kind: 'entrada',
  method: 'efectivo',
  amountCents: 1000,
  note: 'Fondo',
  createdAt: AHORA,
  ...o,
});
const fRecibo = (saleId: string | null, o: Partial<typeof receipt.$inferInsert> = {}): typeof receipt.$inferInsert => ({
  kind: 'pago',
  prefix: 'L-',
  number: 900001,
  saleId,
  issuedAt: AHORA,
  snapshot: {},
  ...o,
});
const fAviso = (o: Partial<typeof gatewayEvent.$inferInsert> = {}): typeof gatewayEvent.$inferInsert => ({
  provider: 'simulado',
  eventId: 'ev-1',
  type: 'cobro.pagado',
  raw: {},
  receivedAt: AHORA,
  ...o,
});
const reembolsoEn = async (tx: Tx, saleId: string) => (await tx.insert(refund).values(fReembolso(saleId)).returning({ id: refund.id }))[0].id;

/** [nombre de la regla que frena, qué se intenta, cómo]. */
const CASOS: [string, string, (tx: Tx, m: Mundo) => Promise<unknown>][] = [
  ['sale_buyer_check', 'una venta sin alumna ni comprador', (tx) => tx.insert(sale).values(fVenta({ studentId: null }))],
  ['sale_buyer_name_check', 'un comprador de 81 letras', (tx) => tx.insert(sale).values(fVenta({ studentId: null, buyerName: 'x'.repeat(81) }))],
  ['sale_expires_check', 'una venta de caja con plazo', (tx) => tx.insert(sale).values(fVenta({ expiresAt: AHORA }))],
  ['sale_expires_check', 'una venta en línea sin plazo', (tx) => tx.insert(sale).values(fVenta({ channel: 'en_linea', status: 'abierta', paidAt: null }))],
  ['sale_amounts_check', 'un total que no es lista menos descuento', (tx) => tx.insert(sale).values(fVenta({ discountCents: 1000 }))],
  ['sale_cortesia_check', 'una cortesía con total', (tx) => tx.insert(sale).values(fVenta({ cortesia: true }))],
  ['sale_paid_check', 'pagada sin hora de pago', (tx) => tx.insert(sale).values(fVenta({ paidAt: null }))],
  ['sale_closed_check', 'vencida sin hora de cierre', (tx) => tx.insert(sale).values(fVenta({ channel: 'en_linea', expiresAt: AHORA, status: 'vencida', paidAt: null }))],
  ['sale_void_check', 'anulada sin su tipo de anulación', (tx) => tx.insert(sale).values(fVenta({ status: 'anulada', voidedAt: AHORA }))],
  ['sale_void_check', 'quién anuló, en una venta sin anular', (tx) => tx.insert(sale).values(fVenta({ voidedBy: 'gaby' }))],
  ['sale_replaced_check', 'reemplazada sin ser rehecha', (tx, m) => tx.insert(sale).values(fVenta({ status: 'anulada', voidedAt: AHORA, voidKind: 'anulada', replacedBy: m.venta }))],
  ['sale_void_note_check', 'una anulación con nota vacía', (tx) => tx.insert(sale).values(fVenta({ status: 'anulada', voidedAt: AHORA, voidKind: 'anulada', voidNote: '' }))],
  ['sale_line_position_check', 'un renglón en la posición 0', (tx, m) => tx.insert(saleLine).values(fRenglon(m.venta, { position: 0 }))],
  ['sale_line_sale_position_idx', 'dos renglones en la misma posición', (tx, m) => tx.insert(saleLine).values(fRenglon(m.venta, { position: 1 }))],
  ['sale_line_amounts_check', 'un descuento mayor que la lista', (tx, m) => tx.insert(saleLine).values(fRenglon(m.venta, { discountCents: 210001, totalCents: -1 }))],
  ['sale_line_cortesia_check', 'una cortesía que no descuenta toda la lista', (tx, m) => tx.insert(saleLine).values(fRenglon(m.venta, { cortesia: true, discountCents: 200000, totalCents: 10000 }))],
  ['sale_line_regalo_check', 'un regalo con paquete', (tx, m) => tx.insert(saleLine).values(fRenglon(m.venta, { kind: 'regalo', packageId: pkg }))],
  ['sale_line_delivery_check', 'sin entregar, pero con paquete', (tx, m) => tx.insert(saleLine).values(fRenglon(m.venta, { packageId: pkg, deliveryIssue: 'Ya tenía la muestra' }))],
  ['sale_line_package_id_unique', 'un paquete en dos renglones', async (tx, m) => {
    await tx.insert(saleLine).values(fRenglon(m.venta, { packageId: pkg }));
    await tx.insert(saleLine).values(fRenglon(m.abierta, { packageId: pkg }));
  }],
  ['payment_amount_check', 'un pago de $0', (tx, m) => tx.insert(payment).values(fPago(m.venta, { amountCents: 0 }))],
  ['payment_provider_check', 'efectivo con pasarela', (tx, m) => tx.insert(payment).values(fPago(m.venta, { provider: 'simulado' }))],
  ['payment_provider_check', 'en línea sin pasarela', (tx, m) => tx.insert(payment).values(fPago(m.abierta, { method: 'en_linea', status: 'pendiente', paidAt: null }))],
  ['payment_provider_check', 'en línea pagado sin referencia', (tx, m) => tx.insert(payment).values(fPago(m.abierta, { method: 'en_linea', provider: 'simulado' }))],
  ['payment_caja_check', 'efectivo pendiente', (tx, m) => tx.insert(payment).values(fPago(m.venta, { status: 'pendiente', paidAt: null }))],
  ['payment_anulado_check', 'un pago en línea anulado', (tx, m) => tx.insert(payment).values(fPago(m.abierta, { method: 'en_linea', provider: 'simulado', providerRef: 'r-1', status: 'anulado', closedAt: AHORA }))],
  ['payment_excess_check', 'efectivo de más', (tx, m) => tx.insert(payment).values(fPago(m.venta, { excess: true }))],
  ['payment_paid_check', 'pagado sin hora', (tx, m) => tx.insert(payment).values(fPago(m.venta, { paidAt: null }))],
  ['payment_traspaso_check', 'traspaso sin el pago de donde sale', (tx, m) => tx.insert(payment).values(fPago(m.venta, { method: 'traspaso' }))],
  ['payment_traspaso_check', 'de dónde sale, sin ser traspaso', (tx, m) => tx.insert(payment).values(fPago(m.venta, { fromPaymentId: m.pago, originPaymentId: m.pago }))],
  ['payment_traspaso_check', 'el pago de origen sin el de donde sale, sin ser traspaso', (tx, m) => tx.insert(payment).values(fPago(m.venta, { originPaymentId: m.pago }))],
  ['payment_failure_code_check', 'un motivo que no es de los seis (S2)', (tx, m) => tx.insert(payment).values(fPago(m.abierta, { method: 'en_linea', provider: 'simulado', status: 'fallido', paidAt: null, closedAt: AHORA, failureCode: 'card_declined' as never }))],
  ['payment_pendiente_idx', 'dos pagos pendientes en una venta', async (tx, m) => {
    const p = fPago(m.abierta, { method: 'en_linea', provider: 'simulado', status: 'pendiente', paidAt: null });
    await tx.insert(payment).values(p);
    await tx.insert(payment).values({ ...p });
  }],
  ['payment_provider_ref_idx', 'la misma referencia dos veces', async (tx, m) => {
    const p = fPago(m.abierta, { method: 'en_linea', provider: 'simulado', providerRef: 'r-igual' });
    await tx.insert(payment).values(p);
    await tx.insert(payment).values({ ...p });
  }],
  ['refund_amount_check', 'un reembolso de $0', (tx, m) => tx.insert(refund).values(fReembolso(m.venta, { amountCents: 0 }))],
  ['refund_pasarela_check', 'a la pasarela sin pago', (tx, m) => tx.insert(refund).values(fReembolso(m.venta, { method: 'pasarela', provider: 'simulado', status: 'pendiente', doneAt: null }))],
  ['refund_pasarela_check', 'en efectivo, pero contra un pago', (tx, m) => tx.insert(refund).values(fReembolso(m.venta, { paymentId: m.pago }))],
  ['refund_caja_check', 'en efectivo y pendiente', (tx, m) => tx.insert(refund).values(fReembolso(m.venta, { status: 'pendiente', doneAt: null }))],
  ['refund_done_check', 'hecho sin hora', (tx, m) => tx.insert(refund).values(fReembolso(m.venta, { doneAt: null }))],
  ['refund_classes_check', 'quitar clases sin decir cuántas', (tx, m) => tx.insert(refund).values(fReembolso(m.venta, { classesEffect: 'quitar_clases' }))],
  ['refund_retry_check', 'un reintento que vuelve a quitar el paquete', async (tx, m) => {
    const primero = await reembolsoEn(tx, m.venta);
    await tx.insert(refund).values(fReembolso(m.venta, { classesEffect: 'quitar_paquete', retryOf: primero }));
  }],
  ['refund_note_check', 'sin nota', (tx, m) => tx.insert(refund).values(fReembolso(m.venta, { note: '' }))],
  ['refund_provider_ref_idx', 'la misma referencia de reembolso dos veces', async (tx, m) => {
    const p = await pagoDePrueba(tx, { saleId: m.venta, amountCents: 1000, method: 'en_linea' });
    const r = fReembolso(m.venta, { method: 'pasarela', paymentId: p, provider: 'simulado', providerRef: 'rr-igual', status: 'pendiente', doneAt: null });
    await tx.insert(refund).values(r);
    await tx.insert(refund).values({ ...r });
  }],
  ['cash_movement_amount_check', 'una entrada negativa', (tx) => tx.insert(cashMovement).values(fMovimiento({ amountCents: -1000 }))],
  ['cash_movement_entrada_check', 'una entrada en terminal', (tx) => tx.insert(cashMovement).values(fMovimiento({ method: 'terminal' }))],
  ['cash_movement_entrada_check', 'un retiro sin motivo', (tx) => tx.insert(cashMovement).values(fMovimiento({ kind: 'retiro', amountCents: -1000, note: null }))],
  ['cash_movement_links_check', 'un cobro sin pago', (tx) => tx.insert(cashMovement).values(fMovimiento({ kind: 'cobro', note: null }))],
  ['cash_movement_pago_idx', 'dos cobros del mismo pago', async (tx, m) => {
    const cobro = fMovimiento({ kind: 'cobro', note: null, paymentId: m.pago, saleId: m.venta });
    await tx.insert(cashMovement).values(cobro);
    await tx.insert(cashMovement).values({ ...cobro });
  }],
  ['cash_movement_reembolso_idx', 'dos devoluciones del mismo reembolso', async (tx, m) => {
    const r = await reembolsoEn(tx, m.venta);
    const devolucion = fMovimiento({ kind: 'devolucion', amountCents: -1000, note: null, refundId: r, saleId: m.venta });
    await tx.insert(cashMovement).values(devolucion);
    await tx.insert(cashMovement).values({ ...devolucion });
  }],
  ['cash_movement_note_check', 'una entrada con motivo vacío', (tx) => tx.insert(cashMovement).values(fMovimiento({ note: '' }))],
  ['cash_cut_arranque_check', 'un arranque que deja fondo', (tx) => tx.insert(cashCut).values({ number: 5002, kind: 'arranque', openingFloatCents: 0, floatLeftCents: 100, createdAt: AHORA })],
  ['cash_cut_float_check', 'un fondo negativo', (tx) => tx.insert(cashCut).values({ number: 5002, kind: 'corte', openingFloatCents: -1, floatLeftCents: 0, createdAt: AHORA })],
  ['cash_cut_number_idx', 'el mismo número de corte', (tx) => tx.insert(cashCut).values({ number: 5001, kind: 'corte', openingFloatCents: 0, floatLeftCents: 0, createdAt: AHORA })],
  ['cash_cut_note_check', 'un corte con nota vacía', (tx) => tx.insert(cashCut).values({ number: 5002, kind: 'corte', openingFloatCents: 0, floatLeftCents: 0, note: '', createdAt: AHORA })],
  ['cash_cut_line_difference_check', 'una diferencia que no es contado − esperado', (tx, m) => tx.insert(cashCutLine).values({ cutId: m.corte, method: 'efectivo', expectedCents: 0, countedCents: 100, differenceCents: 0 })],
  ['cash_cut_line_cut_method_idx', 'dos renglones de efectivo en un corte', async (tx, m) => {
    await tx.insert(cashCutLine).values({ cutId: m.corte, method: 'efectivo', expectedCents: 0, countedCents: 0, differenceCents: 0 });
    await tx.insert(cashCutLine).values({ cutId: m.corte, method: 'efectivo', expectedCents: 0, countedCents: 0, differenceCents: 0 });
  }],
  ['receipt_owner_check', 'un recibo de pago sin venta', (tx) => tx.insert(receipt).values(fRecibo(null))],
  ['receipt_owner_check', 'un «D-» sin su venta (P4)', async (tx, m) => {
    const r = await reembolsoEn(tx, m.venta);
    await tx.insert(receipt).values(fRecibo(null, { kind: 'devolucion', prefix: 'D-', refundId: r }));
  }],
  ['receipt_replaced_check', 'sustituido sin el que lo sustituye', (tx, m) => tx.insert(receipt).values(fRecibo(m.venta, { status: 'sustituido' }))],
  ['receipt_number_check', 'el folio 0', (tx, m) => tx.insert(receipt).values(fRecibo(m.venta, { number: 0 }))],
  ['receipt_kind_number_idx', 'el mismo folio dos veces', async (tx, m) => {
    await tx.insert(receipt).values(fRecibo(m.venta));
    await tx.insert(receipt).values(fRecibo(m.venta));
  }],
  ['folio_counter_next_check', 'un contador en 0', (tx) => tx.insert(folioCounter).values({ kind: 'pago', nextNumber: 0 })],
  ['gateway_event_processed_check', 'aplicado sin hora', (tx) => tx.insert(gatewayEvent).values(fAviso({ result: 'aplicado' }))],
  ['gateway_event_processed_check', 'una hora sin resultado', (tx) => tx.insert(gatewayEvent).values(fAviso({ processedAt: AHORA }))],
  ['gateway_event_attempts_check', 'intentos negativos', (tx) => tx.insert(gatewayEvent).values(fAviso({ attempts: -1 }))],
  ['gateway_event_provider_event_idx', 'el mismo aviso dos veces', async (tx) => {
    await tx.insert(gatewayEvent).values(fAviso());
    await tx.insert(gatewayEvent).values(fAviso());
  }],
  ['money_review_cause_check', 'un pago de más con la causa de otro', (tx, m) => tx.insert(moneyReview).values({ kind: 'pago_de_mas', causeId: randomUUID(), paymentId: m.pago, saleId: m.venta, createdAt: AHORA })],
  ['money_review_cause_check', 'sin entregar, sin su venta', (tx, m) => tx.insert(moneyReview).values({ kind: 'sin_entregar', causeId: m.renglon, saleLineId: m.renglon, createdAt: AHORA })],
  ['money_review_reviewed_check', 'revisado sin quién ni nota', (tx, m) => tx.insert(moneyReview).values({ kind: 'pago_de_mas', causeId: m.pago, paymentId: m.pago, saleId: m.venta, createdAt: AHORA, reviewedAt: AHORA })],
  ['money_review_abierta_idx', 'la misma causa dos veces sin revisar', async (tx, m) => {
    const fila = { kind: 'pago_de_mas' as const, causeId: m.pago, paymentId: m.pago, saleId: m.venta, createdAt: AHORA };
    await tx.insert(moneyReview).values(fila);
    await tx.insert(moneyReview).values({ ...fila });
  }],
  ['money_review_note_check', 'revisado con nota vacía', (tx, m) => tx.insert(moneyReview).values({ kind: 'pago_de_mas', causeId: m.pago, paymentId: m.pago, saleId: m.venta, createdAt: AHORA, reviewedAt: AHORA, reviewedBy: 'gaby', reviewNote: '' })],
  ['student_package_void_check', 'un paquete anulado sin motivo', (tx) => tx.update(studentPackage).set({ voidedAt: AHORA }).where(eq(studentPackage.id, pkg))],
  ['student_package_void_reason_check', 'un motivo de 141 letras', (tx) => tx.update(studentPackage).set({ voidedAt: AHORA, voidReason: 'x'.repeat(141) }).where(eq(studentPackage.id, pkg))],
  ['simulated_charge_status_check', 'un cobro «hecho» del simulado', (tx, m) => tx.insert(simulatedCharge).values({ ref: 'sim-1', kind: 'cobro', paymentId: m.pago, amountCents: 1000, status: 'hecho' })],
  ['simulated_charge_amount_check', 'un cobro del simulado de $0', (tx, m) => tx.insert(simulatedCharge).values({ ref: 'sim-1', kind: 'cobro', paymentId: m.pago, amountCents: 0, status: 'pendiente' })],
];

describe('el esquema del dinero (spec §3)', () => {
  it('cada CHECK de una lista dice lo mismo que su constante', async () => {
    const r = await db.execute<{ conname: string; def: string }>(sql`select conname, pg_get_constraintdef(oid) as def from pg_constraint where contype = 'c'`);
    const defs = new Map(r.rows.map((x) => [x.conname, x.def]));
    for (const [nombre, lista] of LISTAS) {
      const def = defs.get(nombre);
      expect(def, nombre).toBeDefined();
      const valores = [...def!.matchAll(/'([^']+)'::text/g)].map((x) => x[1]);
      expect(valores.sort(), nombre).toEqual([...lista].sort());
    }
    expect(defs.get('credit_movement_reason_check')).toContain("'anulacion'::text");
    expect(defs.get('simulated_charge_status_check')).toContain("'en_proceso'::text");
  });

  it('ninguna columna de quién lleva llave, ni las del simulado (spec §3, I2; plan del 3a, Ajustes P3)', async () => {
    const r = await db.execute<{ tabla: string; columna: string }>(sql`
      select c.conrelid::regclass::text as tabla, a.attname as columna
      from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any (c.conkey)
      where c.contype = 'f'
        and c.conrelid::regclass::text in ('sale', 'payment', 'refund', 'cash_movement', 'cash_cut', 'money_review', 'student_package', 'simulated_charge')
        and (a.attname in ('created_by', 'voided_by', 'registered_by', 'reviewed_by') or c.conrelid::regclass::text = 'simulated_charge')
      order by 1, 2`);
    // La única es la del 2 (student_package.created_by → user, set null), que no cambia.
    expect(r.rows).toEqual([{ tabla: 'student_package', columna: 'created_by' }]);
  });

  it('lo de base que usan los casos es válido (si no, los casos de abajo no probarían nada)', async () => {
    expect(await intento(db, mundo, async () => null)).toBeNull();
  });

  it.each(CASOS)('%s: %s', async (nombre, _que, probar) => {
    const err = await intento(db, mundo, probar);
    expect(mensajeDe(err)).toContain(`"${nombre}"`);
  });
});
