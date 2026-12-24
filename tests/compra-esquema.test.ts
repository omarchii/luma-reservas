import { randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Db, Tx } from '@/db';
import {
  GATEWAY_STATES,
  HOLD_CLOSE_REASONS,
  HOLD_REFORMER_CAMBIOS,
  HOLD_STATUSES,
  MOTIVOS_RECHAZO,
  gatewayEvent,
  payment,
  paymentAttempt,
  paymentHold,
  receipt,
  sale,
} from '@/db/schema';
import { book } from '@/lib/booking/book';
import { grantPackage } from '@/lib/booking/packages';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { AHORA, codigoDe, intento, intentoDePrueba, lugarDePrueba, mensajeDe, pagoDePrueba, tipoId, ventaDePrueba } from './helpers/dinero-filas';

/*
 * G1 del 3b (spec 3b §13): las tablas y columnas de la compra en línea. Las listas de los CHECK dicen lo mismo que sus
 * constantes; cada CHECK y cada único frena lo suyo; los disparadores dejan cambiar solo lo que la spec dice. Todo en una
 * transacción que se deshace (`intento`), como tests/dinero-esquema.test.ts.
 */

let db: Db;
let studio: Studio;
let ana: string;
let bety: string;
let tipo: string;
let clase: string;
let reserva: string;

beforeAll(async () => {
  db = await createTestDb({ compartida: true });
  studio = await makeStudio(db);
  ana = await makeStudent(db, 'Ana');
  bety = await makeStudent(db, 'Bety');
  tipo = await tipoId(db, '12');
  clase = await makeClass(db, studio, '2026-12-22', '09:00');
  await grantPackage(db, SISTEMA, { studentId: bety, typeKey: '12' }, at('2026-12-20', '10:00'));
  reserva = (await book(db, alumna(bety), { studentId: bety, classId: clase, reformerId: studio.reformers[4].id }, at('2026-12-20', '10:00'))).bookingId;
});

type Mundo = { caja: string; pagoCaja: string; enLinea: string; pendiente: string; pagadoEnLinea: string; otraEnLinea: string };

/** Una venta de caja pagada con su pago, una en línea abierta con su pago pendiente, y otra en línea pagada con su pago. */
async function mundo(tx: Tx): Promise<Mundo> {
  const caja = await ventaDePrueba(tx, { studentId: ana, typeId: tipo });
  const pagoCaja = await pagoDePrueba(tx, { saleId: caja.saleId, amountCents: 210000 });
  const enLinea = await ventaDePrueba(tx, { studentId: ana, typeId: tipo, status: 'abierta' });
  const pendiente = await pagoDePrueba(tx, { saleId: enLinea.saleId, amountCents: 210000, method: 'en_linea', status: 'pendiente' });
  const otra = await ventaDePrueba(tx, { studentId: ana, typeId: tipo, status: 'pagada', channel: 'en_linea' });
  const pagadoEnLinea = await pagoDePrueba(tx, { saleId: otra.saleId, amountCents: 210000, method: 'en_linea', status: 'pagado' });
  return { caja: caja.saleId, pagoCaja, enLinea: enLinea.saleId, pendiente, pagadoEnLinea, otraEnLinea: otra.saleId };
}

const lugar = (m: Mundo, o: Partial<Parameters<typeof lugarDePrueba>[1]> = {}) => ({
  saleId: m.enLinea,
  studentId: ana,
  classId: clase,
  reformerId: studio.reformers[0].id,
  classStartsAt: AHORA, // la hora vista (Fable 2, F1): aquí solo importan los CHECK
  ...o,
});
const aviso = async (tx: Tx, eventId: string) =>
  (await tx.insert(gatewayEvent).values({ provider: 'simulado', eventId, type: 'cobro.rechazado', raw: {}, receivedAt: AHORA }).returning({ id: gatewayEvent.id }))[0].id;
const recibo = async (tx: Tx, saleId: string) =>
  (await tx.insert(receipt).values({ kind: 'pago', prefix: 'L-', number: 900001, saleId, issuedAt: AHORA, snapshot: {} }).returning({ id: receipt.id }))[0].id;

const LISTAS: [string, readonly string[]][] = [
  ['payment_hold_status_check', HOLD_STATUSES],
  ['payment_hold_close_reason_check', HOLD_CLOSE_REASONS],
  ['payment_hold_reformer_cambio_check', HOLD_REFORMER_CAMBIOS],
  ['payment_gateway_state_check', GATEWAY_STATES],
  ['payment_attempt_failure_code_check', MOTIVOS_RECHAZO],
];

/** [regla que frena, qué se intenta, cómo]. Cada caso rompe una sola regla. */
const CHECKS: [string, string, (tx: Tx, m: Mundo) => Promise<unknown>][] = [
  // Un insert: un update a una venta lo frena antes `sale_inmutable`.
  ['sale_pedido_check', 'una venta con reformer y sin clase', (tx) =>
    tx.insert(sale).values({
      id: randomUUID(),
      studentId: ana,
      channel: 'en_linea',
      status: 'abierta',
      listTotalCents: 1000,
      discountCents: 0,
      totalCents: 1000,
      expiresAt: AHORA,
      createdAt: AHORA,
      termsVersion: 'v',
      reformerId: studio.reformers[0].id,
    })],
  ['sale_terms_check', 'una venta en línea sin la versión de los Términos', (tx) =>
    tx.insert(sale).values({ id: randomUUID(), studentId: ana, channel: 'en_linea', status: 'abierta', listTotalCents: 1000, discountCents: 0, totalCents: 1000, expiresAt: AHORA, createdAt: AHORA })],
  ['payment_gateway_state_check', 'un pago con un estado de pasarela que no existe', (tx, m) => tx.update(payment).set({ gatewayState: 'pagado' as never }).where(eq(payment.id, m.pendiente))],
  ['receipt_email_attempts_check', 'un recibo con cinco intentos de correo', async (tx, m) => {
    const id = await recibo(tx, m.caja);
    await tx.update(receipt).set({ emailAttempts: 5 }).where(eq(receipt.id, id));
  }],
  ['payment_hold_estado_check', 'un lugar apartado con hora de cierre', (tx, m) => tx.insert(paymentHold).values({ ...lugar(m), expiresAt: AHORA, status: 'apartado', createdAt: AHORA, closedAt: AHORA })],
  ['payment_hold_estado_check', 'un lugar usado sin su reserva', (tx, m) => tx.insert(paymentHold).values({ ...lugar(m), expiresAt: AHORA, status: 'usado', createdAt: AHORA, closedAt: AHORA })],
  ['payment_hold_estado_check', 'un lugar vencido por otra razón que el tiempo', (tx, m) =>
    tx.insert(paymentHold).values({ ...lugar(m), expiresAt: AHORA, status: 'vencido', closeReason: 'clase_cancelada', createdAt: AHORA, closedAt: AHORA })],
  ['payment_hold_estado_check', 'un lugar soltado por tiempo', (tx, m) =>
    tx.insert(paymentHold).values({ ...lugar(m), expiresAt: AHORA, status: 'soltado', closeReason: 'tiempo', createdAt: AHORA, closedAt: AHORA })],
  // Con cierre y razón: el `else` de `payment_hold_estado_check` (que Postgres revisa antes, por nombre) pasa.
  // Cada rama de `payment_hold_estado_check` con su caso: el usado va sin razón, el apartado sin reserva, el soltado con razón.
  ['payment_hold_estado_check', 'un lugar usado con razón', (tx, m) =>
    tx.insert(paymentHold).values({ ...lugar(m), expiresAt: AHORA, status: 'usado', bookingId: reserva, closeReason: 'otra_compra', createdAt: AHORA, closedAt: AHORA })],
  ['payment_hold_estado_check', 'un lugar apartado con reserva', (tx, m) =>
    tx.insert(paymentHold).values({ ...lugar(m), expiresAt: AHORA, status: 'apartado', bookingId: reserva, createdAt: AHORA })],
  // Sin el `is not null` del `else`, la razón vacía daría null (no false) y el CHECK la dejaría pasar.
  ['payment_hold_estado_check', 'un lugar soltado sin razón', (tx, m) =>
    tx.insert(paymentHold).values({ ...lugar(m), expiresAt: AHORA, status: 'soltado', createdAt: AHORA, closedAt: AHORA })],
  ['receipt_email_attempts_check', 'un recibo con intentos de correo negativos', async (tx, m) => {
    const id = await recibo(tx, m.caja);
    await tx.update(receipt).set({ emailAttempts: -1 }).where(eq(receipt.id, id));
  }],
  ['payment_hold_status_check', 'un lugar en un estado que no existe', (tx, m) =>
    tx.insert(paymentHold).values({ ...lugar(m), expiresAt: AHORA, status: 'ofrecido' as never, createdAt: AHORA, closedAt: AHORA, closeReason: 'otra_compra' })],
  ['payment_hold_lugar_idx', 'dos lugares apartados en el mismo reformer de la misma clase', async (tx, m) => {
    await lugarDePrueba(tx, lugar(m));
    await lugarDePrueba(tx, lugar(m, { studentId: bety }));
  }],
  ['payment_hold_alumna_idx', 'dos lugares apartados de la misma alumna', async (tx, m) => {
    await lugarDePrueba(tx, lugar(m));
    await lugarDePrueba(tx, lugar(m, { reformerId: studio.reformers[1].id }));
  }],
  // T13: el reformer de antes y su motivo van juntos (un insert: el update lo frena antes el disparador).
  ['payment_hold_reformer_antes_check', 'un lugar con el reformer de antes y sin por qué cambió', (tx, m) =>
    tx.insert(paymentHold).values({ ...lugar(m), expiresAt: AHORA, status: 'apartado', createdAt: AHORA, reformerAntesId: studio.reformers[1].id })],
  ['payment_hold_reformer_cambio_check', 'un lugar con un motivo de cambio que no existe', (tx, m) =>
    tx.insert(paymentHold).values({ ...lugar(m), expiresAt: AHORA, status: 'apartado', createdAt: AHORA, reformerAntesId: studio.reformers[1].id, reformerCambio: 'pidio' as never })],
  ['payment_hold_reformer_distinto_check', 'un lugar cuyo reformer de antes es el mismo que tiene', (tx, m) =>
    tx.insert(paymentHold).values({ ...lugar(m), expiresAt: AHORA, status: 'apartado', createdAt: AHORA, reformerAntesId: studio.reformers[0].id, reformerCambio: 'fuera' })],
  ['payment_attempt_gateway_event_idx', 'dos intentos del mismo aviso', async (tx, m) => {
    const ev = await aviso(tx, 'ev-1');
    await intentoDePrueba(tx, { paymentId: m.pendiente, studentId: ana, gatewayEventId: ev });
    await intentoDePrueba(tx, { paymentId: m.pendiente, studentId: ana, gatewayEventId: ev });
  }],
  ['payment_attempt_failure_code_check', 'un intento con un motivo que no existe', (tx, m) =>
    tx.insert(paymentAttempt).values({ paymentId: m.pendiente, studentId: ana, failureCode: 'fraude' as never, createdAt: AHORA })],
];

/** [qué se intenta, cómo, el mensaje del disparador (SQLSTATE P0001)]. */
const DISPARADORES: [string, (tx: Tx, m: Mundo) => Promise<unknown>, string][] = [
  ['un lugar usado que vuelve a soltarse', async (tx, m) => {
    const id = await lugarDePrueba(tx, lugar(m, { status: 'usado', bookingId: reserva }));
    await tx.update(paymentHold).set({ status: 'soltado', closeReason: 'otra_compra', bookingId: null }).where(eq(paymentHold.id, id));
  }, 'El lugar apartado no puede pasar de «usado» a «soltado».'],
  ['un lugar apartado al que se le cambia la hora', async (tx, m) => {
    const id = await lugarDePrueba(tx, lugar(m));
    await tx.update(paymentHold).set({ expiresAt: new Date(AHORA.getTime() + 3_600_000) }).where(eq(paymentHold.id, id));
  }, 'El lugar apartado no se edita: solo cambian su estado, su cierre y su reformer mientras sigue apartado.'],
  // La hora de la clase que vio (Fable 2, F1) no cambia: la reserva al pagar la compara con la de la clase.
  ['un lugar vencido al que se le cambia la hora de la clase que vio', async (tx, m) => {
    const id = await lugarDePrueba(tx, lugar(m, { status: 'vencido' }));
    await tx.update(paymentHold).set({ classStartsAt: new Date(AHORA.getTime() + 3_600_000) }).where(eq(paymentHold.id, id));
  }, 'El lugar apartado no se edita: solo cambian su estado, su cierre y su reformer mientras sigue apartado.'],
  ['un lugar vencido al que se le cambia el reformer', async (tx, m) => {
    const id = await lugarDePrueba(tx, lugar(m, { status: 'vencido' }));
    await tx.update(paymentHold).set({ reformerId: studio.reformers[1].id }).where(eq(paymentHold.id, id));
  }, 'El lugar apartado no se edita: solo cambian su estado, su cierre y su reformer mientras sigue apartado.'],
  // El reformer cambia solo con el lugar apartado antes y después: en el UPDATE que lo cierra, no (spec 3b §5.7).
  ['un lugar al que se le cambia el reformer en el mismo UPDATE que lo cierra', async (tx, m) => {
    const id = await lugarDePrueba(tx, lugar(m));
    await tx.update(paymentHold).set({ status: 'soltado', closeReason: 'otra_compra', closedAt: AHORA, reformerId: studio.reformers[1].id }).where(eq(paymentHold.id, id));
  }, 'El lugar apartado no se edita: solo cambian su estado, su cierre y su reformer mientras sigue apartado.'],
  // T13: el reformer de antes y por qué cambió, solo en el UPDATE que le cambia el reformer a un lugar apartado.
  ['un lugar vencido al que se le anota el reformer de antes', async (tx, m) => {
    const id = await lugarDePrueba(tx, lugar(m, { status: 'vencido' }));
    await tx.update(paymentHold).set({ reformerAntesId: studio.reformers[1].id, reformerCambio: 'fuera' }).where(eq(paymentHold.id, id));
  }, 'El lugar apartado no se edita: solo cambian su estado, su cierre y su reformer mientras sigue apartado.'],
  ['un lugar apartado al que se le anota el reformer de antes sin cambiarle el reformer', async (tx, m) => {
    const id = await lugarDePrueba(tx, lugar(m));
    await tx.update(paymentHold).set({ reformerAntesId: studio.reformers[1].id, reformerCambio: 'fuera' }).where(eq(paymentHold.id, id));
  }, 'El reformer de antes es el que tenía el lugar, y se anota solo al cambiarle el reformer.'],
  ['un lugar al que se le anota de antes un reformer que no tenía', async (tx, m) => {
    const id = await lugarDePrueba(tx, lugar(m));
    await tx.update(paymentHold).set({ reformerId: studio.reformers[1].id, reformerAntesId: studio.reformers[2].id, reformerCambio: 'fuera' }).where(eq(paymentHold.id, id));
  }, 'El reformer de antes es el que tenía el lugar, y se anota solo al cambiarle el reformer.'],
  ['un lugar al que se le borra el reformer de antes sin cambiarle el reformer', async (tx, m) => {
    const id = await lugarDePrueba(tx, lugar(m));
    await tx.update(paymentHold).set({ reformerId: studio.reformers[1].id, reformerAntesId: studio.reformers[0].id, reformerCambio: 'fuera' }).where(eq(paymentHold.id, id));
    await tx.update(paymentHold).set({ reformerAntesId: null, reformerCambio: null }).where(eq(paymentHold.id, id));
  }, 'El reformer de antes es el que tenía el lugar, y se anota solo al cambiarle el reformer.'],
  // Quien le cambie el reformer sin decir cuál tenía (una unión mal resuelta) truena aquí, en vez de dejar sin aviso o con uno viejo.
  ['un lugar al que se le cambia el reformer sin anotar el que tenía', async (tx, m) => {
    const id = await lugarDePrueba(tx, lugar(m));
    await tx.update(paymentHold).set({ reformerId: studio.reformers[1].id }).where(eq(paymentHold.id, id));
  }, 'Al cambiarle el reformer a un lugar apartado se anota el que tenía (reformer_antes_id) y por qué cambió.'],
  ['un lugar al que se le cambia el reformer otra vez y se queda con el aviso viejo', async (tx, m) => {
    const id = await lugarDePrueba(tx, lugar(m));
    await tx.update(paymentHold).set({ reformerId: studio.reformers[1].id, reformerAntesId: studio.reformers[0].id, reformerCambio: 'fuera' }).where(eq(paymentHold.id, id));
    await tx.update(paymentHold).set({ reformerId: studio.reformers[2].id }).where(eq(paymentHold.id, id));
  }, 'Al cambiarle el reformer a un lugar apartado se anota el que tenía (reformer_antes_id) y por qué cambió.'],
  ['un lugar soltado al que se le cambia la razón', async (tx, m) => {
    const id = await lugarDePrueba(tx, lugar(m, { status: 'soltado', closeReason: 'clase_movida' }));
    await tx.update(paymentHold).set({ closeReason: 'clase_cancelada' }).where(eq(paymentHold.id, id));
  }, 'El cierre del lugar apartado se anota una vez, al cerrarlo.'],
  ['borrar un lugar', async (tx, m) => {
    const id = await lugarDePrueba(tx, lugar(m));
    await tx.delete(paymentHold).where(eq(paymentHold.id, id));
  }, 'El dinero no se borra (payment_hold).'],
  ['editar un intento', async (tx, m) => {
    const id = await intentoDePrueba(tx, { paymentId: m.pendiente, studentId: ana });
    await tx.update(paymentAttempt).set({ failureCode: 'fondos' }).where(eq(paymentAttempt.id, id));
  }, 'Los intentos de pago no se editan.'],
  ['borrar un intento', async (tx, m) => {
    const id = await intentoDePrueba(tx, { paymentId: m.pendiente, studentId: ana });
    await tx.delete(paymentAttempt).where(eq(paymentAttempt.id, id));
  }, 'El dinero no se borra (payment_attempt).'],
  ['el estado en la pasarela de un pago ya pagado', (tx, m) => tx.update(payment).set({ gatewayState: 'en_proceso' }).where(eq(payment.id, m.pagadoEnLinea)),
    'El estado en la pasarela y la hora de la consulta solo cambian mientras el pago no está pagado.'],
  ['la hora de la consulta de un pago ya pagado', (tx, m) => tx.update(payment).set({ checkedAt: AHORA }).where(eq(payment.id, m.pagadoEnLinea)),
    'El estado en la pasarela y la hora de la consulta solo cambian mientras el pago no está pagado.'],
  // El `anulado` del IF: un pago de caja anulado tampoco cambia su estado en la pasarela ni su hora de consulta.
  ['el estado en la pasarela de un pago anulado', async (tx, m) => {
    const id = await pagoDePrueba(tx, { saleId: m.caja, amountCents: 1000, status: 'anulado' });
    await tx.update(payment).set({ gatewayState: 'en_proceso' }).where(eq(payment.id, id));
  }, 'El estado en la pasarela y la hora de la consulta solo cambian mientras el pago no está pagado.'],
  ['la hora de la consulta de un pago anulado', async (tx, m) => {
    const id = await pagoDePrueba(tx, { saleId: m.caja, amountCents: 1000, status: 'anulado' });
    await tx.update(payment).set({ checkedAt: AHORA }).where(eq(payment.id, id));
  }, 'El estado en la pasarela y la hora de la consulta solo cambian mientras el pago no está pagado.'],
  ['el correo de un recibo que ya se mandó', async (tx, m) => {
    const id = await recibo(tx, m.caja);
    await tx.update(receipt).set({ emailedAt: AHORA }).where(eq(receipt.id, id));
    await tx.update(receipt).set({ emailedAt: new Date(AHORA.getTime() + 60_000) }).where(eq(receipt.id, id));
  }, 'El correo del recibo se anota una vez, al mandarse.'],
  ['la clase que pidió una venta', (tx, m) => tx.update(sale).set({ classId: clase }).where(eq(sale.id, m.enLinea)),
    'La venta no se edita: solo cambian su estado y sus columnas de cierre.'],
  // Una venta con su clase y su reformer, válida: lo único que frena es el disparador.
  ['el reformer que pidió una venta', async (tx) => {
    const id = randomUUID();
    await tx.insert(sale).values({
      id, studentId: ana, channel: 'en_linea', status: 'abierta', listTotalCents: 1000, discountCents: 0, totalCents: 1000,
      expiresAt: AHORA, createdAt: AHORA, classId: clase, reformerId: studio.reformers[0].id, termsVersion: '2026-12-01',
    });
    await tx.update(sale).set({ reformerId: studio.reformers[1].id }).where(eq(sale.id, id));
  }, 'La venta no se edita: solo cambian su estado y sus columnas de cierre.'],
  ['la versión de los Términos de una venta', (tx, m) => tx.update(sale).set({ termsVersion: 'otra' }).where(eq(sale.id, m.enLinea)),
    'La venta no se edita: solo cambian su estado y sus columnas de cierre.'],
];

/** Lo que sí se deja (si no, los disparadores frenarían de más). */
const PERMITIDOS: [string, (tx: Tx, m: Mundo) => Promise<unknown>][] = [
  // T13: con el reformer, el que tenía y por qué cambió; y otra vez, con el último cambio.
  ['el reformer de un lugar que sigue apartado (spec 3b §5.7), con el de antes y por qué cambió, dos veces', async (tx, m) => {
    const id = await lugarDePrueba(tx, lugar(m));
    await tx.update(paymentHold).set({ reformerId: studio.reformers[1].id, reformerAntesId: studio.reformers[0].id, reformerCambio: 'fuera' }).where(eq(paymentHold.id, id));
    await tx.update(paymentHold).set({ reformerId: studio.reformers[2].id, reformerAntesId: studio.reformers[1].id, reformerCambio: 'cedido' }).where(eq(paymentHold.id, id));
  }],
  ['el reformer de un lugar apartado que se mueve y regresa al primero (el de antes es el segundo)', async (tx, m) => {
    const [tres, cinco] = [studio.reformers[2].id, studio.reformers[4].id];
    const id = await lugarDePrueba(tx, lugar(m, { reformerId: tres }));
    await tx.update(paymentHold).set({ reformerId: cinco, reformerAntesId: tres, reformerCambio: 'fuera' }).where(eq(paymentHold.id, id));
    await tx.update(paymentHold).set({ reformerId: tres, reformerAntesId: cinco, reformerCambio: 'fuera' }).where(eq(paymentHold.id, id));
    const [h] = await tx.select().from(paymentHold).where(eq(paymentHold.id, id));
    expect(h).toMatchObject({ reformerId: tres, reformerAntesId: cinco, reformerCambio: 'fuera' });
  }],
  ['cerrar un lugar con el reformer de antes anotado (las dos columnas se quedan)', async (tx, m) => {
    const id = await lugarDePrueba(tx, lugar(m));
    await tx.update(paymentHold).set({ reformerId: studio.reformers[1].id, reformerAntesId: studio.reformers[0].id, reformerCambio: 'fuera' }).where(eq(paymentHold.id, id));
    await tx.update(paymentHold).set({ status: 'vencido', closeReason: 'tiempo', closedAt: AHORA }).where(eq(paymentHold.id, id));
  }],
  ['cerrar un lugar: vencido, soltado o usado, en el mismo UPDATE', async (tx, m) => {
    const a = await lugarDePrueba(tx, lugar(m));
    await tx.update(paymentHold).set({ status: 'vencido', closeReason: 'tiempo', closedAt: AHORA }).where(eq(paymentHold.id, a));
    const b = await lugarDePrueba(tx, lugar(m));
    await tx.update(paymentHold).set({ status: 'soltado', closeReason: 'clase_cancelada', closedAt: AHORA }).where(eq(paymentHold.id, b));
    const c = await lugarDePrueba(tx, lugar(m));
    await tx.update(paymentHold).set({ status: 'usado', bookingId: reserva, closedAt: AHORA }).where(eq(paymentHold.id, c));
  }],
  ['el estado en la pasarela, su hora y el motivo de un pago pendiente', (tx, m) =>
    tx.update(payment).set({ gatewayState: 'rechazado', checkedAt: AHORA, failureCode: 'fondos' }).where(eq(payment.id, m.pendiente))],
  ['el estado en la pasarela en el mismo UPDATE que lo paga', (tx, m) =>
    tx.update(payment).set({ status: 'pagado', providerRef: 'ref-1', paidAt: AHORA, gatewayState: null, checkedAt: AHORA }).where(eq(payment.id, m.pendiente))],
  ['los intentos y la siguiente hora del correo, y el correo mandado una vez', async (tx, m) => {
    const id = await recibo(tx, m.caja);
    await tx.update(receipt).set({ emailAttempts: 1, emailNextTryAt: AHORA }).where(eq(receipt.id, id));
    await tx.update(receipt).set({ emailedAt: AHORA, emailNextTryAt: null }).where(eq(receipt.id, id));
  }],
  ['una venta en línea con su clase, su reformer y sus Términos', (tx) =>
    tx.insert(sale).values({
      id: randomUUID(), studentId: ana, channel: 'en_linea', status: 'abierta', listTotalCents: 1000, discountCents: 0, totalCents: 1000,
      expiresAt: AHORA, createdAt: AHORA, classId: clase, reformerId: studio.reformers[0].id, termsVersion: '2026-12-01',
    })],
];

describe('el esquema de la compra en línea (spec 3b §13)', () => {
  it('cada CHECK de una lista dice lo mismo que su constante', async () => {
    const r = await db.execute<{ conname: string; def: string }>(sql`select conname, pg_get_constraintdef(oid) as def from pg_constraint where contype = 'c'`);
    const defs = new Map(r.rows.map((x) => [x.conname, x.def]));
    for (const [nombre, lista] of LISTAS) {
      const def = defs.get(nombre);
      expect(def, nombre).toBeDefined();
      expect([...def!.matchAll(/'([^']+)'::text/g)].map((x) => x[1]).sort(), nombre).toEqual([...lista].sort());
    }
  });

  it('lo de base que usan los casos es válido', async () => {
    expect(await intento(db, mundo, async () => null)).toBeNull();
  });

  it.each(CHECKS)('%s: %s', async (nombre, _que, probar) => {
    expect(mensajeDe(await intento(db, mundo, probar))).toContain(`"${nombre}"`);
  });

  it.each(DISPARADORES)('el disparador frena %s', async (_que, probar, mensaje) => {
    const err = await intento(db, mundo, probar);
    expect(codigoDe(err)).toBe('P0001');
    expect(mensajeDe(err)).toContain(mensaje);
  });

  it.each(PERMITIDOS)('se deja: %s', async (_que, probar) => {
    expect(await intento(db, mundo, probar)).toBeNull();
  });

  it('las columnas nuevas arrancan vacías, y el recibo con cero intentos', async () => {
    const err = await intento(db, mundo, async (tx, m) => {
      const [v] = await tx.select().from(sale).where(eq(sale.id, m.caja));
      expect([v.classId, v.reformerId, v.termsVersion]).toEqual([null, null, null]);
      const [p] = await tx.select().from(payment).where(eq(payment.id, m.pendiente));
      expect([p.gatewayState, p.checkedAt]).toEqual([null, null]);
      const [r] = await tx.select().from(receipt).where(eq(receipt.id, await recibo(tx, m.caja)));
      expect([r.emailedAt, r.emailAttempts, r.emailNextTryAt]).toEqual([null, 0, null]);
      const [h] = await tx.select().from(paymentHold).where(eq(paymentHold.id, await lugarDePrueba(tx, lugar(m))));
      expect([h.reformerAntesId, h.reformerCambio]).toEqual([null, null]);
    });
    expect(err).toBeNull();
  });
});
