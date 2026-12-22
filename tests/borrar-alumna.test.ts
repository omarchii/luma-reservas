import { and, eq, inArray, sql } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import {
  acuityImportStudent, auditLog, booking, cashMovement, classSession, creditMovement, freezeRequest, gatewayEvent, moneyReview, payment, pushSubscription, receipt, refund, sale, student, studentNotification,
  studentPackage, studentSession, studentVerification, user, waitlistEntry,
} from '@/db/schema';
import { aplicarPlan, ultimaFecha } from '@/lib/acuity/aplicar';
import { fotoDeLaBase } from '@/lib/acuity/foto';
import { armarPlan, correosDeLosDatos } from '@/lib/acuity/plan';
import { borrarAlumna, buscarRestos, DOMINIO_BORRADA, planBorrarAlumna } from '@/lib/apertura/borrar-alumna';
import { crearAlumnaEnTx } from '@/lib/equipo/alumna-datos';
import { runBookingTick } from '@/lib/booking/clock';
import { book } from '@/lib/booking/book';
import { grantPackage } from '@/lib/booking/packages';
import { joinWaitlist } from '@/lib/booking/waitlist';
import { deliverPending } from '@/lib/avisos/entrega';
import { mandarRecibosPendientes } from '@/lib/compra/correo-recibo';
import { ESCENA, EXPORTADO_EL, datosDeEscena, escenaAcuity } from './helpers/acuity';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { AHORA, cuentaCompleta, ELLA, escenaCompleta, llenarY, rastros } from './helpers/borrar-alumna';
import { compraDePrueba, pagarCompraDePrueba } from './helpers/compra';
import { createTestDb } from './helpers/db';
import { avisoGuardadoDePrueba, reembolsoPasarelaDePrueba } from './helpers/dinero';
import { makeEquipo } from './helpers/equipo';

let db: Db;
let studio: Studio;
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
});

const plan = async (renuncia = false, correo = ELLA.email) => {
  const p = await planBorrarAlumna(db, correo, AHORA, { renuncia });
  if (!p) throw new Error('No la encontró');
  return p;
};
const borrar = async (renuncia = true, correo = ELLA.email, now = AHORA) => borrarAlumna(db, { correo, codigo: (await plan(renuncia, correo)).codigo, renuncia }, now);
/** Todas las filas de la base, para comparar que no cambió nada. */
const todo = async () => {
  const { rows } = await db.execute(sql`select table_name as t from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by 1`);
  const out: Record<string, unknown> = {};
  for (const { t } of rows as { t: string }[]) out[t] = (await db.execute(sql`select row_to_json(x)::text as j from ${sql.identifier(t)} x order by 1`)).rows;
  return out;
};
const candadosPuestos = async () =>
  (await db.execute(sql`select tgname from pg_trigger where not tgisinternal and tgenabled = 'D'`)).rows;

describe('el seco', () => {
  it('dice qué pasaría y no escribe nada', async () => {
    const e = await escenaCompleta(db, studio);
    const antes = await todo();
    const p = await plan();
    expect(p).toMatchObject({ studentId: e.id, correo: ELLA.email, seBorra: { sesiones: 1, aparatos: 1 }, seQueda: { ventas: 2, pagos: 2, asistencias: 1, paquetes: 2 }, importadaDeAcuity: false });
    expect(p.reservas.map((r) => [r.classId, r.regresa])).toEqual([[e.hoy, false], [e.lunes, true]]);
    // 12 - tomada - hoy (tarde) = 10 (la del lunes regresa) y 3.
    expect(p.sinUsar.map((x) => x.quedan).sort()).toEqual([10, 3]);
    expect(p.detiene).toHaveLength(1);
    expect(p.detiene[0]).toContain('--renuncia-a-clases');
    expect((await plan(true)).detiene).toEqual([]);
    expect(await todo()).toEqual(antes);
  });

  it('encuentra el correo sin importar mayúsculas ni espacios; con uno que no existe, null', async () => {
    const id = await makeStudent(db, 'Ana');
    expect((await planBorrarAlumna(db, `  ${id.toUpperCase()}@PRUEBA.mx `, AHORA))?.studentId).toBe(id);
    expect(await planBorrarAlumna(db, 'nadie@ejemplo.mx', AHORA)).toBeNull();
  });

  it('el mismo estado da el mismo código; una reserva más da otro', async () => {
    const e = await escenaCompleta(db, studio);
    const uno = await plan(true);
    expect((await plan(true)).codigo).toBe(uno.codigo);
    expect((await plan(false)).codigo).not.toBe(uno.codigo);
    await book(db, alumna(e.id), { studentId: e.id, classId: await makeClass(db, studio, '2026-12-23', '08:00') }, AHORA);
    expect((await plan(true)).codigo).not.toBe(uno.codigo);
  });
});

describe('borrar', () => {
  it('no queda nada de ella en toda la base, salvo su nombre en el recibo', async () => {
    await escenaCompleta(db, studio);
    expect((await rastros(db)).length).toBeGreaterThan(20);
    const r = await borrar();
    expect(r).toMatchObject({ reservasCanceladas: 2, listas: 0, notasPorRevisar: [] });
    expect(await rastros(db)).toEqual(['receipt: quiroz', 'receipt: xiomara', 'receipt: zarzuela']);
    const restos = await buscarRestos(db, { correo: ELLA.email, telefono: ELLA.phone, nombre: `${ELLA.name} ${ELLA.lastName}` });
    expect([...new Set(restos.map((x) => `${x.tabla}.${x.columna} ${x.que}`))]).toEqual(['receipt.snapshot nombre']);
    expect(await candadosPuestos()).toEqual([]);
  });

  it('el dinero, los movimientos y las asistencias se quedan iguales', async () => {
    const e = await escenaCompleta(db, studio);
    const foto = async () => ({
      ventas: await db.select({ id: sale.id, status: sale.status, total: sale.totalCents, creada: sale.createdAt, de: sale.studentId }).from(sale).orderBy(sale.id),
      pagos: await db.select().from(payment).orderBy(payment.id),
      reembolsos: await db.select({ id: refund.id, monto: refund.amountCents, status: refund.status }).from(refund),
      caja: await db.select({ id: cashMovement.id, monto: cashMovement.amountCents, creado: cashMovement.createdAt }).from(cashMovement).orderBy(cashMovement.id),
      recibos: await db.select({ numero: receipt.number, snapshot: receipt.snapshot }).from(receipt).orderBy(receipt.id),
      tomada: await db.select().from(booking).where(eq(booking.id, e.tomada)),
      paquetes: await db.select().from(studentPackage).orderBy(studentPackage.id),
    });
    const antes = await foto();
    const movAntes = await db.select().from(creditMovement).orderBy(creditMovement.id);
    await borrar();
    expect(await foto()).toEqual(antes);
    // Solo se agrega la clase que regresa por cancelar a tiempo (y la que se usa, en 0).
    const mov = await db.select().from(creditMovement).orderBy(creditMovement.id);
    expect(mov.filter((m) => movAntes.some((x) => x.id === m.id))).toEqual(movAntes);
    expect(mov.filter((m) => !movAntes.some((x) => x.id === m.id)).map((m) => m.delta).sort()).toEqual([0, 1]);
  });

  it('su fila queda sin nadie, sin poder entrar, y el aviso de la pasarela conserva el cobro', async () => {
    const e = await escenaCompleta(db, studio);
    await borrar();
    const [s] = await db.select().from(student).where(eq(student.id, e.id));
    expect(s).toMatchObject({ name: 'Alumna borrada', lastName: '', phone: null, birthDate: null, image: null, emergencyName: '', emergencyPhone: '', active: false, emailVerified: false });
    expect(s.email).toMatch(new RegExp(`^[0-9a-f-]{36}@${DOMINIO_BORRADA}$`));
    const [g] = await db.select().from(gatewayEvent).where(eq(gatewayEvent.id, e.avisoId));
    expect(g.raw).toEqual({ ...e.raw, data: { object: { ...e.raw.data.object, customer_info: { customer_id: 'cus_1', name: '[borrado]', email: '[borrado]', phone: '[borrado]' } } } });
    expect(await db.select().from(freezeRequest)).toMatchObject([{ status: 'retirada', reason: 'otro', reasonNote: null }, { status: 'retirada', reason: 'otro', reasonNote: null }]);
    expect(await db.select().from(studentVerification)).toEqual([]);
    const frases = (await db.select().from(auditLog).where(eq(auditLog.actorId, e.equipoId))).map((a) => a.summary);
    expect(frases).toContain('Dio de alta a Alumna borrada');
    expect(frases).toContain('Le regresó a Alumna borrada una clase · Otro');
    expect((await db.select().from(moneyReview))[0].reviewNote).toBe('Hablé con Alumna borrada al [borrado]');
  });

  it('una que nunca compró ni reservó', async () => {
    const id = await makeStudent(db, 'Ana');
    await cuentaCompleta(db, id);
    expect(await borrar(false)).toMatchObject({ studentId: id, reservasCanceladas: 0 });
    expect(await rastros(db)).toEqual([]);
  });

  it('una importada de Acuity', async () => {
    db = await createTestDb(); // la escena trae su propio estudio
    const escena = await escenaAcuity(db);
    const datos = datosDeEscena();
    const { corte, ahora } = ESCENA;
    const foto = await fotoDeLaBase(db, correosDeLosDatos(datos), corte, ultimaFecha(datos, corte), ahora);
    const p = armarPlan(datos, foto, { corte, exportHora: EXPORTADO_EL, descuentaAlReservar: true });
    await aplicarPlan(db, datos, { corte, exportHora: EXPORTADO_EL, planHash: p.hash, planSeco: p }, ahora);
    const [eva] = await db.select().from(student).where(eq(student.id, escena.eva));
    const seco = await planBorrarAlumna(db, eva.email, ahora, { renuncia: true });
    expect(seco).toMatchObject({ importadaDeAcuity: true, detiene: [] });
    await borrarAlumna(db, { correo: eva.email, codigo: seco!.codigo, renuncia: true }, ahora);
    expect(await rastros(db, [`"${eva.email}`])).toEqual([]);
    const [imp] = await db.select().from(acuityImportStudent).where(eq(acuityImportStudent.studentId, escena.eva));
    expect(imp.email).toMatch(new RegExp(`@${DOMINIO_BORRADA}$`));
    expect(await candadosPuestos()).toEqual([]);
  });

  it('otra alumna con el mismo nombre no se toca, y su nota de clase se avisa', async () => {
    const e = await escenaCompleta(db, studio);
    const otra = await makeStudent(db, ELLA.name);
    await db.update(student).set({ lastName: ELLA.lastName }).where(eq(student.id, otra));
    await grantPackage(db, SISTEMA, { studentId: otra, typeKey: '12' }, AHORA);
    await book(db, alumna(otra), { studentId: otra, classId: e.lunes }, AHORA);
    await db.insert(auditLog).values({ action: 'alumna.alta', entity: 'alumna', entityId: otra, summary: `Dio de alta a ${ELLA.name} ${ELLA.lastName}` });
    // Un correo que contiene el de ella: sus códigos no son suyos.
    await db.insert(studentVerification).values({ id: 'ajena', identifier: `sign-in-otp-la.${ELLA.email}`, value: '1:0', expiresAt: at('2026-12-21', '10:00') });
    const r = await borrar();
    expect(r!.notasPorRevisar).toHaveLength(1);
    expect(await db.select().from(student).where(eq(student.id, otra))).toMatchObject([{ name: ELLA.name, lastName: ELLA.lastName, active: true }]);
    expect((await db.select().from(auditLog).where(eq(auditLog.entityId, otra)))[0].summary).toContain(ELLA.name);
    expect((await db.select().from(classSession).where(eq(classSession.id, e.lunes)))[0].staffNote).toContain(ELLA.name);
    expect((await db.select().from(studentVerification)).map((v) => v.id)).toEqual(['ajena']);
  });

  it('dos veces no hace daño, y con el correo libre entra como cuenta nueva sin heredar nada', async () => {
    const e = await escenaCompleta(db, studio);
    const { codigo } = await plan(true);
    await borrarAlumna(db, { correo: ELLA.email, codigo, renuncia: true }, AHORA);
    const antes = await todo();
    expect(await borrarAlumna(db, { correo: ELLA.email, codigo, renuncia: true }, AHORA)).toBeNull();
    expect(await todo()).toEqual(antes);
    const [s] = await db.select().from(student).where(eq(student.id, e.id));
    await expect(planBorrarAlumna(db, s.email, AHORA)).rejects.toThrow('ya se borró');

    const equipo = await makeEquipo(db, 'duena');
    const nueva = await db.transaction((tx) => crearAlumnaEnTx(tx, equipo, { ...ELLA, birthDate: null } as Parameters<typeof crearAlumnaEnTx>[2], AHORA));
    expect(nueva).not.toBe(e.id);
    const p = await plan();
    expect(p).toMatchObject({ studentId: nueva, seQueda: { ventas: 0, pagos: 0, asistencias: 0, paquetes: 0 }, reservas: [], sinUsar: [], importadaDeAcuity: false });
  });

  it('una con la cuenta en pausa también se borra, con sus reservas', async () => {
    const e = await escenaCompleta(db, studio);
    await db.update(student).set({ active: false }).where(eq(student.id, e.id));
    expect(await borrar()).toMatchObject({ reservasCanceladas: 2 });
    expect((await db.select().from(student).where(eq(student.id, e.id)))[0].active).toBe(false);
  });

  it('los relojes de después no fallan ni le mandan nada', async () => {
    await escenaCompleta(db, studio);
    await db.update(receipt).set({ emailedAt: null, emailAttempts: 0 });
    expect((await plan(true)).recibosPorMandar).toBeGreaterThan(0);
    await borrar();
    const correos: string[] = [];
    for (const t of [at('2026-12-20', '10:01'), at('2026-12-20', '12:30'), at('2026-12-22', '12:00'), at('2027-01-05', '12:00'), at('2027-01-14', '12:00')]) {
      await runBookingTick(db, t);
      await deliverPending(db, t, { sendEmail: async (m) => void correos.push(m.to), push: null, origin: 'https://app.ejemplo.mx', assetsBase: 'https://app.ejemplo.mx' });
      await mandarRecibosPendientes(db, t, { armar: (r) => ({ to: r.correo, subject: '', html: '', text: '' }) as never, enviar: async (m) => correos.push(m.to) });
    }
    expect(correos).toEqual([]);
    expect(await db.select().from(receipt).where(sql`${receipt.emailedAt} is not null`)).toEqual([]);
    expect(await rastros(db)).toEqual(['receipt: quiroz', 'receipt: xiomara', 'receipt: zarzuela']);
  });
});

describe('sus lugares', () => {
  it('su reserva se cancela, el lugar se ofrece a la fila y quien lo recibe sí tiene su aviso', async () => {
    const e = await escenaCompleta(db, studio);
    await llenarY(db, e.lunes, 4, AHORA);
    const sig = await makeStudent(db, 'Siguiente');
    await grantPackage(db, SISTEMA, { studentId: sig, typeKey: '12' }, AHORA);
    const { entryId } = await joinWaitlist(db, alumna(sig), { studentId: sig, classId: e.lunes }, AHORA);
    await borrar();
    expect((await db.select().from(booking).where(inArray(booking.id, e.reservas))).map((b) => b.status)).not.toContain('reservada');
    expect((await db.select().from(waitlistEntry).where(eq(waitlistEntry.id, entryId)))[0].status).toBe('ofrecida');
    expect(await db.select().from(studentNotification).where(eq(studentNotification.studentId, sig))).toHaveLength(1);
    // «Se liberó tu lugar» sale al celular, nunca por correo (`channelsFor`).
    await db.insert(studentSession).values({ id: 'ses-sig', token: 't-sig', userId: sig, expiresAt: at('2027-01-20', '10:00') });
    await db.insert(pushSubscription).values({ studentId: sig, sessionId: 'ses-sig', endpoint: 'https://push.ejemplo/sig', p256dh: 'k', auth: 'a', lastSeenAt: AHORA });
    const alCelular: string[] = [];
    await deliverPending(db, AHORA, { sendEmail: async () => undefined, push: async (d) => (alCelular.push(d.endpoint), 'ok'), origin: 'https://app.ejemplo.mx', assetsBase: 'https://app.ejemplo.mx' });
    expect(alCelular).toEqual(['https://push.ejemplo/sig']);
    expect(await db.select().from(studentNotification).where(eq(studentNotification.studentId, e.id))).toEqual([]);
  });

  it('sale de la fila; si tenía el lugar ofrecido, pasa a la siguiente', async () => {
    const e = await escenaCompleta(db, studio);
    const clase = await makeClass(db, studio, '2026-12-23', '08:00');
    const [primera] = await llenarY(db, clase, 5, AHORA);
    await joinWaitlist(db, alumna(e.id), { studentId: e.id, classId: clase }, AHORA);
    const sig = await makeStudent(db, 'Siguiente');
    await grantPackage(db, SISTEMA, { studentId: sig, typeKey: '12' }, AHORA);
    await joinWaitlist(db, alumna(sig), { studentId: sig, classId: clase }, at('2026-12-20', '10:01'));
    const { cancelBooking } = await import('@/lib/booking/cancel');
    const [b] = await db.select().from(booking).where(and(eq(booking.classId, clase), eq(booking.studentId, primera)));
    await cancelBooking(db, alumna(primera), { studentId: primera, bookingId: b.id }, at('2026-12-20', '10:02'));
    const now = at('2026-12-20', '10:03');
    const p = await planBorrarAlumna(db, ELLA.email, now, { renuncia: true });
    expect(p!.listas).toMatchObject([{ ofrecida: true }]);
    await borrarAlumna(db, { correo: ELLA.email, codigo: p!.codigo, renuncia: true }, now);
    const filas = await db.select({ de: waitlistEntry.studentId, status: waitlistEntry.status }).from(waitlistEntry).where(eq(waitlistEntry.classId, clase));
    expect(filas).toContainEqual({ de: e.id, status: 'retirada' });
    expect(filas).toContainEqual({ de: sig, status: 'ofrecida' });
  });
});

describe('se detiene, sin cambiar nada', () => {
  async function detenida(que: RegExp, renuncia = true) {
    const antes = await todo();
    const p = await plan(renuncia);
    expect(p.detiene.join('\n')).toMatch(que);
    await expect(borrarAlumna(db, { correo: ELLA.email, codigo: p.codigo, renuncia }, AHORA)).rejects.toThrow('No se borró nada');
    expect(await todo()).toEqual(antes);
  }
  let id: string;
  beforeEach(async () => {
    id = await makeStudent(db, 'Ana');
    await db.update(student).set(ELLA).where(eq(student.id, id));
  });

  it('compra abierta con su pago pendiente y su lugar apartado', async () => {
    const classId = await makeClass(db, studio, '2026-12-23', '08:00');
    await compraDePrueba(db, { studentId: id, now: AHORA, classId, reformerId: studio.reformers[0].id });
    await detenida(/compra sin terminar[\s\S]*pago pendiente[\s\S]*lugar apartado/);
  });
  it('compra abierta sin pago', async () => {
    await compraDePrueba(db, { studentId: id, now: AHORA, pendiente: null });
    await detenida(/compra sin terminar/);
  });
  it.each(['en_proceso', 'sin_respuesta'] as const)('pago vencido que la pasarela no aclara (%s)', async (gatewayState) => {
    const c = await compraDePrueba(db, { studentId: id, now: AHORA, status: 'vencida' });
    await db.update(payment).set({ status: 'vencido', gatewayState }).where(eq(payment.id, c.paymentId));
    await detenida(/no ha aclarado/);
  });
  it('un pago vencido ya aclarado no la detiene', async () => {
    const c = await compraDePrueba(db, { studentId: id, now: AHORA, status: 'vencida' });
    await db.update(payment).set({ status: 'vencido' }).where(eq(payment.id, c.paymentId));
    expect((await plan()).detiene).toEqual([]);
  });
  it('devolución en curso, algo en «Por revisar» y un aviso sin aplicar', async () => {
    const c = await compraDePrueba(db, { studentId: id, now: AHORA });
    await pagarCompraDePrueba(db, c, AHORA);
    expect((await plan(true)).detiene).toEqual([]);
    const refundId = await reembolsoPasarelaDePrueba(db, { saleId: c.saleId, paymentId: c.paymentId, montoCents: 100, now: AHORA });
    await detenida(/devolución en curso/);
    await db.update(refund).set({ status: 'fallido' }).where(eq(refund.id, refundId));
    await db.insert(moneyReview).values({ kind: 'reembolso_fallido', causeId: refundId, refundId, saleId: c.saleId });
    await detenida(/1 asunto en «Por revisar»/);
  });
  it('un aviso sin aplicar que solo trae su correo, y no el de otra que lo contiene', async () => {
    await avisoGuardadoDePrueba(db, { raw: { data: { email: `la.${ELLA.email}` } } });
    expect((await plan()).detiene).toEqual([]);
    await avisoGuardadoDePrueba(db, { raw: { data: { email: ELLA.email.toUpperCase() } } });
    await detenida(/1 aviso de la pasarela/);
  });
  it.each(['12', 'ilimitado'])('clases sin usar (%s) si no renuncia; vencidas no cuentan', async (typeKey) => {
    await grantPackage(db, SISTEMA, { studentId: id, typeKey }, at('2026-10-01', '10:00'));
    expect((await plan()).detiene).toEqual([]);
    await grantPackage(db, SISTEMA, { studentId: id, typeKey }, AHORA);
    await detenida(/clases sin usar/, false);
    expect((await plan(true)).detiene).toEqual([]);
  });
  it('ya llegó a su clase de hoy', async () => {
    await grantPackage(db, SISTEMA, { studentId: id, typeKey: '12' }, AHORA);
    const { bookingId } = await book(db, alumna(id), { studentId: id, classId: await makeClass(db, studio, '2026-12-20', '10:10') }, at('2026-12-19', '10:00'));
    await db.update(booking).set({ attendance: 'llego' }).where(eq(booking.id, bookingId));
    await detenida(/espera a que termine/);
  });
  it('el código ya no es el del seco', async () => {
    const { codigo } = await plan(true);
    await grantPackage(db, SISTEMA, { studentId: id, typeKey: '12' }, AHORA);
    const antes = await todo();
    await expect(borrarAlumna(db, { correo: ELLA.email, codigo, renuncia: true }, AHORA)).rejects.toThrow('Algo cambió');
    expect(await todo()).toEqual(antes);
  });
});

it('buscarRestos dice lo que no es suyo: una cuenta del equipo con el mismo correo', async () => {
  await escenaCompleta(db, studio);
  await db.insert(user).values({ id: 'u1', name: 'Otra', email: ELLA.email, role: 'recepcion', emailVerified: true });
  await borrar();
  const restos = await buscarRestos(db, { correo: ELLA.email, telefono: ELLA.phone, nombre: 'Nadie Aquí' });
  expect(restos).toEqual([{ tabla: 'user', columna: 'email', que: 'correo', n: 1 }]);
});
