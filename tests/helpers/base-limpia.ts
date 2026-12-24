import { randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import type { Db } from '@/db';
import * as t from '@/db/schema';
import { book } from '@/lib/booking/book';
import { grantPackage } from '@/lib/booking/packages';
import { at, makeClass, makeSlots, makeStudent, makeStudio, SISTEMA } from './booking';
import { compraDePrueba } from './compra';
import { makeMember } from './db';
import { avisoGuardadoDePrueba, pagoEnLineaPagadoDePrueba, ventaDeCajaDePrueba } from './dinero';
import { guardar, intentoDePrueba, lugarDePrueba, pagoDePrueba, reembolsoDePrueba, ventaDePrueba } from './dinero-filas';

/** La hora de la limpieza en las pruebas: el lunes 28, a las 9 de la noche. */
export const AHORA = at('2026-12-28', '21:00');
const ANTES = at('2026-12-23', '09:00');
export const NOMBRE_ALUMNA = 'Xóchitl Reservada';

/** Una fila por cada llave de esa tabla; vacía si no tiene. */
export async function cuenta(db: Pick<Db, 'execute'>, tabla: string): Promise<number> {
  return Number(((await db.execute(sql`select count(*)::int as n from ${sql.identifier(tabla)}`)).rows[0] as { n: number }).n);
}

/**
 * Una base de prueba con algo en **todas** las tablas que la limpieza toca (y en varias de las que se quedan): dos alumnas
 * con todo lo suyo, ventas de caja, en línea y del 2, regalos, devoluciones, cortes, avisos y bitácora. Los renglones que
 * apuntan a otro de su misma tabla (paquete en fila, venta rehecha, traspaso, recibo sustituido, devolución repetida) van
 * también: son los que podrían atorar el borrado.
 */
export async function baseConPruebas(db: Db) {
  const studio = await makeStudio(db);
  const equipo = await makeMember(db, { name: 'Gerente', permissions: [] });
  const [otraCoach] = await db.insert(t.teamMember).values({ name: 'Cami', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning();
  const [slot] = await makeSlots(db, [{ weekday: 2, startTime: '18:00', coachId: studio.coachId }]);
  const ana = await makeStudent(db, NOMBRE_ALUMNA);
  const bea = await makeStudent(db, 'Bea');
  await db.update(t.student).set({ celebratedGoal: 10, noClassesNoticeAt: ANTES, phone: '+52 998 000 1111' });

  // Clases: una pasada, una que ya empezó, y cuatro futuras (tal cual, cancelada, movida y con otra coach).
  const pasada = await makeClass(db, studio, '2026-12-24', '08:00');
  const empezada = await makeClass(db, studio, '2026-12-28', '20:30');
  const futura = await makeClass(db, studio, '2026-12-29', '08:00');
  const cancelada = await makeClass(db, studio, '2026-12-29', '18:00');
  await db.update(t.classSession).set({ status: 'cancelada', cancelledAt: ANTES, cancelOrigen: 'clase', cancelReason: `Lo pidió ${NOMBRE_ALUMNA}` }).where(eq(t.classSession.id, cancelada));
  const movida = await makeClass(db, studio, '2026-12-29', '19:00');
  await db.update(t.classSession).set({ movedAt: ANTES, movedFrom: at('2026-12-29', '18:00'), ajustadaAt: ANTES }).where(eq(t.classSession.id, movida));
  const conOtra = await makeClass(db, studio, '2026-12-30', '18:00');
  await db.update(t.classSession).set({ slotId: slot, coachId: otraCoach.id, ajustadaAt: ANTES }).where(eq(t.classSession.id, conOtra));

  // Paquetes (el segundo espera al primero), reservas en la pasada y en la futura, y sus movimientos.
  const pkg = await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, ANTES);
  const enFila = await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '3' }, ANTES);
  await db.update(t.studentPackage).set({ followsId: pkg }).where(eq(t.studentPackage.id, enFila));
  await grantPackage(db, SISTEMA, { studentId: bea, typeKey: '12' }, ANTES);
  const { bookingId } = await book(db, SISTEMA, { studentId: ana, classId: pasada }, ANTES);
  const { bookingId: enFutura } = await book(db, SISTEMA, { studentId: bea, classId: futura }, ANTES);
  await db.insert(t.waitlistEntry).values({ classId: futura, studentId: ana });
  await db.insert(t.freezeRequest).values({ packageId: pkg, studentId: ana, fromDate: '2027-01-04', toDate: '2027-01-08', reason: 'viaje' });
  await db.insert(t.packageAdjustment).values({
    studentId: ana, packageId: pkg, kind: 'devolver', bookingId, reason: 'cortesia', classesDelta: 1, expiresBefore: '2027-01-19', expiresAfter: '2027-01-19', movimientosDespues: 2, createdAt: ANTES,
  });

  // Lo personal de cada una.
  for (const id of [ana, bea]) {
    const sesion = randomUUID();
    await db.insert(t.studentSession).values({ id: sesion, userId: id, token: randomUUID(), expiresAt: AHORA });
    await db.insert(t.studentAccount).values({ id: randomUUID(), userId: id, accountId: id, providerId: 'credential' });
    await db.insert(t.studentHealth).values({ studentId: id, pregnant: false });
    await db.insert(t.studentNote).values({ studentId: id, text: 'Nota' });
    await db.insert(t.studentNotificationPref).values({ studentId: id });
    await db.insert(t.pushSubscription).values({ studentId: id, sessionId: sesion, endpoint: `https://push/${id}`, p256dh: 'x', auth: 'x' });
    await db.insert(t.studentNotification).values({ studentId: id, kind: 'recordatorio', title: 'Hola', href: '/', dedupeKey: `prueba:${id}` });
  }
  await db.insert(t.studentVerification).values({ id: randomUUID(), identifier: 'x', value: 'x', expiresAt: AHORA });
  await db.insert(t.studentRateLimit).values({ id: randomUUID(), key: 'x', count: 1, lastRequest: 1 });

  // Dinero de caja: una venta con recibo, un regalo visto, una del 2 (con su copia), una rehecha y un traspaso.
  const caja = await ventaDeCajaDePrueba(db, { studentId: ana, typeKey: '12', conRecibo: true, now: ANTES });
  const regalo = await ventaDeCajaDePrueba(db, { studentId: bea, typeKey: '3', cortesia: true, now: ANTES });
  await db.insert(t.cortesiaVista).values({ saleId: regalo.saleId, studentId: bea, seenAt: ANTES });
  // Lo del 3c: la venta ya vista, la marca de «¿Cuadra el día?» y el correo al que se mandó el recibo.
  await db.insert(t.ventaVista).values({ saleId: caja.saleId, studentId: ana, seenAt: ANTES });
  const [cobro] = await db.select().from(t.cashMovement).where(eq(t.cashMovement.saleId, caja.saleId));
  await db.insert(t.cashMovementCheck).values({ movementId: cobro.id, checkedBy: equipo.id, checkedAt: ANTES });
  await db.insert(t.receiptEmail).values({ id: randomUUID(), receiptId: caja.recibo!.receiptId, toEmail: 'ana@ejemplo.mx', sentBy: equipo.id, createdAt: ANTES, sentAt: ANTES });
  const [tipo] = await db.select().from(t.packageType).where(eq(t.packageType.key, '12'));
  let devolucion = '';
  const bien = await guardar(db, async (tx) => {
    const rehecha = await ventaDePrueba(tx, { studentId: ana, typeId: tipo.id });
    const p1 = await pagoDePrueba(tx, { saleId: rehecha.saleId, amountCents: 210000 });
    const nueva = await ventaDePrueba(tx, { studentId: ana, typeId: tipo.id });
    await pagoDePrueba(tx, { saleId: nueva.saleId, amountCents: 210000, method: 'traspaso', fromPaymentId: p1, originPaymentId: p1 });
    await tx.update(t.sale).set({ status: 'anulada', voidKind: 'rehecha', voidedAt: ANTES, replacedBy: nueva.saleId }).where(eq(t.sale.id, rehecha.saleId));
  });
  if (bien) throw bien;

  // En línea, con el simulado: pagada, con su lugar usado, su aviso, un rechazo, y una devolución que falló y se repitió.
  const compra = await compraDePrueba(db, { studentId: bea, now: ANTES, classId: futura, reformerId: studio.reformers[4].id, lugar: null });
  await pagoEnLineaPagadoDePrueba(db, { paymentId: compra.paymentId!, now: ANTES });
  await lugarDePrueba(db, { saleId: compra.saleId, studentId: bea, classId: futura, reformerId: studio.reformers[4].id, status: 'usado', bookingId: enFutura, createdAt: ANTES });
  const aviso = await avisoGuardadoDePrueba(db, { tipo: 'cobro.pagado', paymentId: compra.paymentId, processedAt: ANTES, result: 'aplicado', receivedAt: ANTES });
  await intentoDePrueba(db, { paymentId: compra.paymentId!, studentId: bea, gatewayEventId: aviso });
  await db.insert(t.simulatedCharge).values({ ref: 'sim_1', kind: 'cobro', paymentId: compra.paymentId!, amountCents: 210000, status: 'pagado' });
  await db.insert(t.moneyReview).values({ kind: 'aviso_no_cuadra', causeId: aviso, gatewayEventId: aviso });
  const mal = await guardar(db, async (tx) => {
    const fallida = await reembolsoDePrueba(tx, { saleId: compra.saleId, paymentId: compra.paymentId!, amountCents: 1000, method: 'pasarela', status: 'fallido' });
    devolucion = await reembolsoDePrueba(tx, { saleId: compra.saleId, paymentId: compra.paymentId!, amountCents: 1000, method: 'pasarela', status: 'hecho', retryOf: fallida });
  });
  if (mal) throw mal;

  // Recibos: uno sustituido por otro y una «D-». Los folios quedan adelantados.
  const [viejo] = await db.select().from(t.receipt);
  const [nuevo] = await db
    .insert(t.receipt)
    .values({ kind: 'pago', prefix: 'L-', number: 90, saleId: caja.saleId, issuedAt: ANTES, snapshot: { cliente: NOMBRE_ALUMNA } })
    .returning();
  await db.update(t.receipt).set({ status: 'sustituido', replacedBy: nuevo.id }).where(eq(t.receipt.id, viejo.id));
  await db.insert(t.receipt).values({ kind: 'devolucion', prefix: 'D-', number: 1, saleId: compra.saleId, refundId: devolucion, issuedAt: ANTES, snapshot: {} });
  await db.execute(sql`update folio_counter set next_number = next_number + 1 where kind = 'devolucion'`);

  // Un corte normal con su cobro, y el de arranque con dinero de las ventas del 2.
  const [corte] = await db.insert(t.cashCut).values({ number: 2, kind: 'corte', openingFloatCents: 0, floatLeftCents: 0, createdAt: ANTES }).returning();
  await db.insert(t.cashCutLine).values({ cutId: corte.id, method: 'efectivo', expectedCents: 210000, countedCents: 210000, differenceCents: 0 });
  await db.update(t.cashMovement).set({ cutId: corte.id }).where(eq(t.cashMovement.saleId, caja.saleId));
  await sinCandadosDePrueba(db, 'cash_cut_line', async () => {
    await db.execute(sql`update cash_cut_line set expected_cents = 210000, counted_cents = 210000 where method = 'efectivo' and cut_id = (select id from cash_cut where kind = 'arranque')`);
  });
  await sinCandadosDePrueba(db, 'package_sale', async () => {
    await db.insert(t.packageSale).values({ id: caja.saleId, packageId: caja.packageId, studentId: ana, totalCents: 210000, listPriceCents: 210000, createdAt: ANTES });
  });
  await sinCandadosDePrueba(db, 'package_sale_payment', async () => {
    await db.insert(t.packageSalePayment).values({ saleId: caja.saleId, method: 'efectivo', amountCents: 210000, createdAt: ANTES });
  });

  // Avisos del equipo, días abiertos, estado del sistema y bitácora: lo que se va y lo que se queda.
  await db.insert(t.notification).values({ userId: equipo.id, message: 'Bea reservó', href: '/panel' });
  await db.insert(t.diaAbierto).values({ localDate: '2026-12-31', por: equipo.id });
  await db.insert(t.systemState).values({ key: 'reservas.clases_hasta', value: '2027-01-20' }).onConflictDoNothing();
  const linea = (entity: string, entityId: string | null, summary: string) => ({ actorId: equipo.id, action: `${entity}.x`, entity, entityId, summary });
  await db.insert(t.auditLog).values([
    linea('alumna', ana, `Dio de alta a ${NOMBRE_ALUMNA}`),
    linea('reserva', bookingId, `Reservó a ${NOMBRE_ALUMNA}`),
    linea('venta', caja.saleId, `${NOMBRE_ALUMNA} pagó`),
    linea('aviso_pasarela', aviso, 'No cuadra'),
    linea('por_revisar', randomUUID(), 'Revisó'),
    linea('student_notification', randomUUID(), 'Le avisó'),
    linea('clase', pasada, 'Corrigió la lista'),
    linea('clase', cancelada, 'SE QUEDA: canceló una clase futura'),
    linea('politica', 'x', 'SE QUEDA: cambió una política'),
    linea('user', equipo.id, 'SE QUEDA: agregó una cuenta'),
  ]);
  return { studio, equipo, ana, bea, pasada, empezada, futura, cancelada, movida, conOtra, compra, caja };
}

/** Escribe en una tabla sin sus candados, solo para armar la escena (una venta del 2 ya no se puede insertar). */
async function sinCandadosDePrueba(db: Db, tabla: string, hacer: () => Promise<void>) {
  await db.execute(sql`alter table ${sql.identifier(tabla)} disable trigger user`);
  await hacer();
  await db.execute(sql`alter table ${sql.identifier(tabla)} enable trigger user`);
}
