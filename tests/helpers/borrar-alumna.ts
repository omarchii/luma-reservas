import { randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import type { Db, DbOrTx } from '@/db';
import {
  classSession, freezeRequest, moneyReview, pushSubscription, student, studentAccount, studentHealth, studentNote, studentNotification, studentNotificationPref,
  studentRateLimit, studentSession, studentVerification,
} from '@/db/schema';
import { logAudit } from '@/lib/audit';
import { closeFinishedClasses } from '@/lib/booking/clock';
import { book } from '@/lib/booking/book';
import { SISTEMA, alumna, at, idDeAlumna, makeClass, makeStudent, type Studio } from './booking';
import { compraDePrueba, pagarCompraDePrueba } from './compra';
import { avisoGuardadoDePrueba, reembolsoPasarelaDePrueba, ventaDeCajaDePrueba } from './dinero';
import { makeEquipo } from './equipo';
import { grantPackage } from '@/lib/booking/packages';

/** Una alumna inventada con algo suyo en cada lugar donde la app guarda datos (borrar-alumna). */

export const AHORA = at('2026-12-20', '10:00');
export const ELLA = { name: 'Xiomara', lastName: 'Zarzuela Quiroz', email: 'xiomara.zarzuela@ejemplo.mx', phone: '+52 998 765 4321' };
const NOMBRE = `${ELLA.name} ${ELLA.lastName}`;
/** Pedazos que no existen en ningún otro dato: si alguno aparece después de borrar, quedó algo. */
export const SEÑAS = ['xiomara', 'zarzuela', 'quiroz', '7654321', '765 4321', 'secretonota', 'secretolesion', 'secretopausa', 'tránsito', '9981230099', 'secretofoto', 'secretohash', 'secretotoken', 'secretoaparato'];

/** Busca cada seña en todos los renglones de todas las tablas, por fuera de `buscarRestos`. */
export async function rastros(db: DbOrTx, señas: readonly string[] = SEÑAS): Promise<string[]> {
  const { rows } = await db.execute(sql`select table_name as t from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by 1`);
  const out: string[] = [];
  for (const { t } of rows as { t: string }[]) {
    const r = await db.execute(sql`select row_to_json(x)::text as j from ${sql.identifier(t)} x`);
    for (const { j } of r.rows as { j: string }[]) for (const s of señas) if (j.toLowerCase().includes(s)) out.push(`${t}: ${s}`);
  }
  return [...new Set(out)].sort();
}

/** Su cuenta: contraseña, sesión, aparato, códigos, avisos, salud y nota. */
export async function cuentaCompleta(db: Db, id: string) {
  const pase = `pase-${id}`;
  await db.update(student).set({ ...ELLA, emailVerified: true, image: 'https://lh3.ejemplo/secretofoto', birthDate: '1994-05-06', emergencyName: 'Tránsito', emergencyPhone: '9981230099', termsVersion: 'prueba', termsAcceptedAt: AHORA }).where(eq(student.id, id));
  await db.insert(studentHealth).values({ studentId: id, hasInjury: true, injury: 'SECRETOLESION', consentAt: AHORA, consentVersion: 'prueba' });
  await db.insert(studentNote).values({ studentId: id, text: 'SECRETONOTA' });
  await db.insert(studentAccount).values({ id: `cuenta-${id}`, accountId: id, providerId: 'credential', userId: id, password: 'SECRETOHASH' });
  await db.insert(studentSession).values({ id: `ses-${id}`, token: `SECRETOTOKEN-${id}`, userId: id, expiresAt: at('2027-01-20', '10:00') });
  await db.insert(pushSubscription).values({ studentId: id, sessionId: `ses-${id}`, endpoint: `https://push.ejemplo/SECRETOAPARATO-${id}`, p256dh: 'k', auth: 'a' });
  await db.insert(studentNotificationPref).values({ studentId: id });
  const vence = at('2026-12-21', '10:00');
  await db.insert(studentVerification).values([
    { id: `v1-${id}`, identifier: `sign-in-otp-${ELLA.email}`, value: '123456:0', expiresAt: vence },
    { id: `v2-${id}`, identifier: `change-email-otp-${id}:nueva@ejemplo.mx`, value: '123456:0', expiresAt: vence },
    { id: pase, identifier: `contrasena:ses-${id}`, value: id, expiresAt: vence },
    // De una sesión que ya no existe: solo se sabe que es suyo por su pase.
    { id: `v4-${id}`, identifier: `ya-entraste:cerrada`, value: pase, expiresAt: vence },
  ]);
  await db.insert(studentRateLimit).values({ id: `r-${id}`, key: `/algo/${ELLA.email}`, count: 1, lastRequest: 1 });
}

export type Escena = Awaited<ReturnType<typeof escenaCompleta>>;

/**
 * Todo a la vez, y sin nada que la detenga salvo sus clases sin usar: una venta de caja con recibo, una en línea ya
 * aplicada con su aviso y una devolución que no salió (revisada), una clase tomada, dos reservas, una fila y una pausa.
 */
export async function escenaCompleta(db: Db, studio: Studio) {
  const id = idDeAlumna();
  await db.insert(student).values({ id, ...ELLA });
  await cuentaCompleta(db, id);
  const caja = await ventaDeCajaDePrueba(db, { studentId: id, typeKey: '12', conRecibo: true, now: at('2026-12-10', '09:00') });
  const pasada = await makeClass(db, studio, '2026-12-15', '08:00');
  const tomada = await book(db, alumna(id), { studentId: id, classId: pasada }, at('2026-12-14', '09:00'));
  await closeFinishedClasses(db, at('2026-12-15', '10:00'));

  const compra = await compraDePrueba(db, { studentId: id, now: at('2026-12-16', '09:00'), typeKey: '3' });
  await pagarCompraDePrueba(db, compra, at('2026-12-16', '09:05'));
  const raw = { type: 'order.paid', data: { object: { id: 'ord_1', payment_status: 'paid', customer_info: { customer_id: 'cus_1', name: NOMBRE, email: ELLA.email, phone: '+529987654321' }, metadata: { pago_id: compra.paymentId } } } };
  const avisoId = await avisoGuardadoDePrueba(db, { tipo: 'cobro.pagado', proveedor: 'conekta', raw, processedAt: AHORA, result: 'aplicado', paymentId: compra.paymentId, note: `Es de ${NOMBRE}` });
  const refundId = await reembolsoPasarelaDePrueba(db, { saleId: compra.saleId, paymentId: compra.paymentId, montoCents: 100, status: 'fallido', now: AHORA });
  const [rev] = await db
    .insert(moneyReview)
    .values({ kind: 'reembolso_fallido', causeId: refundId, refundId, saleId: compra.saleId, reviewedBy: 'alguien', reviewedAt: AHORA, reviewNote: `Hablé con ${ELLA.name} al 9987654321` })
    .returning({ id: moneyReview.id });

  // El lunes, a tiempo; hoy a las 11, ya tarde.
  const lunes = await makeClass(db, studio, '2026-12-22', '08:00');
  const hoy = await makeClass(db, studio, '2026-12-20', '11:00');
  const r1 = await book(db, alumna(id), { studentId: id, classId: lunes }, at('2026-12-19', '09:00'));
  const r2 = await book(db, alumna(id), { studentId: id, classId: hoy }, at('2026-12-18', '09:00'));
  await db.update(classSession).set({ staffNote: `Traer liga para ${ELLA.name}` }).where(eq(classSession.id, lunes));
  await db.insert(freezeRequest).values([
    { packageId: caja.packageId, studentId: id, fromDate: '2027-01-02', toDate: '2027-01-08', reason: 'otro', reasonNote: 'SECRETOPAUSA', status: 'en_revision' },
    { packageId: caja.packageId, studentId: id, fromDate: '2026-12-11', toDate: '2026-12-12', reason: 'enfermedad', status: 'retirada' },
  ]);
  const [aviso] = await db
    .insert(studentNotification)
    .values({ studentId: id, kind: 'clase_cancelada', title: `Hola, ${ELLA.name}`, href: '/', dedupeKey: `x:${randomUUID()}` })
    .returning({ id: studentNotification.id });

  const e = await makeEquipo(db, 'recepcion');
  const anota = (action: string, entity: string, entityId: string, summary: string) => logAudit(db, { actorId: e.id, action, entity, entityId, summary });
  await anota('alumna.alta', 'alumna', id, 'Dio de alta a Xiomarita Zarzuela');
  await anota('alumna.devolver', 'alumna', id, `Le regresó a ${NOMBRE} una clase · Se enfermó`);
  await anota('reserva.reservar', 'reserva', r1.bookingId, `Reservó a ${NOMBRE} en la clase del mar 22 dic · 8:00 AM`);
  await anota('venta.pago_en_linea', 'venta', compra.saleId, `${NOMBRE} pagó 3 clases en línea`);
  await anota('por_revisar.revisado', 'por_revisar', rev.id, `Revisó una devolución de $1 a ${NOMBRE} que no salió: listo`);
  await anota('aviso.enterada', 'student_notification', aviso.id, `Le avisó a ${NOMBRE} de la clase cancelada de las 8:00 AM`);
  return { id, caja, compra, avisoId, raw, lunes, hoy, pasada, tomada: tomada.bookingId, reservas: [r1.bookingId, r2.bookingId], equipoId: e.id };
}

/** `faltan` alumnas nuevas, cada una con su paquete, reservan en la clase. */
export async function llenarY(db: Db, classId: string, faltan: number, now: Date): Promise<string[]> {
  const ids: string[] = [];
  for (let i = 1; i <= faltan; i++) {
    const s = await makeStudent(db, `Relleno ${i}`);
    await grantPackage(db, SISTEMA, { studentId: s, typeKey: '12' }, now);
    await book(db, alumna(s), { studentId: s, classId }, now);
    ids.push(s);
  }
  return ids;
}
