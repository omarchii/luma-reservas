import { and, eq, inArray, sql } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import {
  acuityImportStudent, auditLog, booking, cashMovement, classSession, creditMovement, freezeRequest, gatewayEvent, moneyReview, notification, packageAdjustment, payment, pushSubscription, receipt, refund, sale, student, studentAccount, studentNote, studentNotification,
  studentPackage, studentSession, studentVerification, user, waitlistEntry,
} from '@/db/schema';
import { aplicarPlan, ultimaFecha } from '@/lib/acuity/aplicar';
import { DOMINIO_BORRADA } from '@/lib/alumna-borrada';
import { fotoDeLaBase } from '@/lib/acuity/foto';
import { armarPlan, correosDeLosDatos } from '@/lib/acuity/plan';
import { saveHealth } from '@/lib/alumna/health';
import { borrarAlumna, buscarRestos, loQueQuedo, planBorrarAlumna, queSeBusca } from '@/lib/apertura/borrar-alumna';
import { crearAlumnaEnTx } from '@/lib/equipo/alumna-datos';
import { notifyUsers } from '@/lib/notifications/service';
import { runBookingTick } from '@/lib/booking/clock';
import { book } from '@/lib/booking/book';
import { grantPackage } from '@/lib/booking/packages';
import { joinWaitlist } from '@/lib/booking/waitlist';
import { deliverPending } from '@/lib/avisos/entrega';
import { avisarCorreoNoAceptado } from '@/lib/compra/aviso-correo';
import { mandarRecibosPendientes } from '@/lib/compra/correo-recibo';
import { ESCENA, EXPORTADO_EL, datosDeEscena, escenaAcuity } from './helpers/acuity';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { AHORA, cuentaCompleta, ELLA, escenaCompleta, llenarY, rastros } from './helpers/borrar-alumna';
import { compraDePrueba, pagarCompraDePrueba } from './helpers/compra';
import { createTestDb } from './helpers/db';
import { anularDePrueba, avisoGuardadoDePrueba, reembolsoPasarelaDePrueba, ventaDeCajaDePrueba } from './helpers/dinero';
import { makeEquipo } from './helpers/equipo';
import { ajustarPaquete, deshacerCambio } from '@/lib/equipo/saldo';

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
    expect((await db.select().from(moneyReview))[0].reviewNote).toBe('[borrado]');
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

describe('lo escrito a mano, para leerlo', () => {
  /** Con sus candados quitados: lo escribe la prueba, no la app. */
  const aMano = (que: ReturnType<typeof sql>) =>
    db.transaction(async (tx) => {
      await tx.execute(sql`set local session_replication_role = replica`);
      await tx.execute(que);
    });

  it('lo de su dinero se borra; de sus clases, el seco y el final dicen dónde (qué y cuándo), nunca el texto, y el texto se queda', async () => {
    const e = await escenaCompleta(db, studio);
    await aMano(sql`update refund set note = 'Se embarazó y ya no puede venir'`);
    await aMano(sql`update cash_movement set note = 'Lo pagó su mamá, está operada'`);
    await db.update(classSession).set({ staffNote: 'Xio embarazada, cuidar' }).where(eq(classSession.id, e.pasada));
    const p = await plan(true);
    expect(p.porLeer).toEqual([
      { que: 'La nota de una clase', cuando: 'Mar 15 dic · 8:00 AM' },
      { que: 'La nota de una clase', cuando: 'Mar 22 dic · 8:00 AM' },
    ]);
    expect(p.seBorra.notas).toBe(3);
    const r = await borrar();
    expect(r!.porLeer).toEqual(p.porLeer);
    expect(JSON.stringify([p, r])).not.toMatch(/embaraz|operada|liga para|Hablé/i);
    expect((await db.select().from(refund))[0].note).toBe('[borrado]');
    expect((await db.select().from(classSession).where(eq(classSession.id, e.pasada)))[0].staffNote).toBe('Xio embarazada, cuidar');
  });

  it('por qué se canceló su clase, también; por qué se anuló su venta, no: se borra; sin nada escrito, vacío', async () => {
    const id = await makeStudent(db, 'Ana');
    await db.update(student).set(ELLA).where(eq(student.id, id));
    expect((await plan(true)).porLeer).toEqual([]);
    const v = await ventaDeCajaDePrueba(db, { studentId: id, typeKey: '3', conRecibo: true, now: at('2026-12-11', '09:00') });
    await anularDePrueba(db, { saleId: v.saleId, now: at('2026-12-11', '09:30') });
    await aMano(sql`update sale set void_note = 'Está enferma'`);
    await grantPackage(db, SISTEMA, { studentId: id, typeKey: '12' }, AHORA);
    const classId = await makeClass(db, studio, '2026-12-23', '08:00');
    await book(db, alumna(id), { studentId: id, classId }, AHORA);
    await db.update(classSession).set({ cancelReason: 'Solo venía ella' }).where(eq(classSession.id, classId));
    const p = await plan(true);
    expect(p.porLeer).toEqual([{ que: 'Por qué se canceló una clase', cuando: 'Mié 23 dic · 8:00 AM' }]);
    expect(p.seBorra.notas).toBe(1);
  });

  it('cada nota de su dinero y de sus paquetes queda en «[borrado]», y sus candados vuelven', async () => {
    const e = await escenaCompleta(db, studio);
    const v = await ventaDeCajaDePrueba(db, { studentId: e.id, typeKey: '3', conRecibo: true, now: at('2026-12-11', '09:00') });
    await anularDePrueba(db, { saleId: v.saleId, now: at('2026-12-11', '09:30') });
    await aMano(sql`update sale set void_note = 'Está enferma' where id = ${v.saleId}`);
    await aMano(sql`update refund set note = 'x'`);
    await aMano(sql`update cash_movement set note = ${'ñ'.repeat(280)}`);
    await aMano(sql`update student_package set void_reason = 'Está enferma', voided_at = ${AHORA.toISOString()} where id = (select package_id from sale_line where sale_id = ${v.saleId})`);
    await db.update(auditLog).set({ summary: 'Revisó una devolución de $1 a Xiomara Zarzuela Quiroz que no salió: está enferma' }).where(eq(auditLog.action, 'por_revisar.revisado'));
    const movimientos = await db.select().from(creditMovement).where(eq(creditMovement.studentId, e.id));
    await borrar();
    const notas = async () => ({
      ventas: (await db.select().from(sale).where(eq(sale.id, v.saleId))).map((x) => x.voidNote),
      reembolsos: (await db.select().from(refund)).map((x) => x.note),
      caja: [...new Set((await db.select().from(cashMovement)).map((x) => x.note))],
      revisiones: (await db.select().from(moneyReview)).map((x) => x.reviewNote),
      paquetes: (await db.select().from(studentPackage).where(sql`${studentPackage.id} = (select package_id from sale_line where sale_id = ${v.saleId})`)).map((x) => x.voidReason),
      bitacora: (await db.select().from(auditLog).where(eq(auditLog.action, 'por_revisar.revisado'))).map((x) => x.summary),
    });
    const B = '[borrado]';
    expect(await notas()).toEqual({ ventas: [B], reembolsos: [B], caja: [B], revisiones: [B], paquetes: [B], bitacora: [`Revisó una devolución de $1 a Alumna borrada que no salió: ${B}`] });
    // Lo que escribe la app en sus movimientos de clases no es una nota a mano.
    const despues = await db.select().from(creditMovement).where(eq(creditMovement.studentId, e.id));
    for (const m of movimientos) expect(despues.find((x) => x.id === m.id)?.note).toBe(m.note);
    // Los candados: quitados, otra vez puestos, y de verdad detienen.
    expect(await candadosPuestos()).toEqual([]);
    for (const [t, c] of [['sale', 'void_note'], ['refund', 'note'], ['cash_movement', 'note'], ['money_review', 'review_note'], ['student_package', 'void_reason']]) {
      await expect(db.execute(sql`update ${sql.identifier(t)} set ${sql.identifier(c)} = 'otra' where ${sql.identifier(c)} is not null`), t).rejects.toThrow();
    }
  });

  it('lo que anotó la app de su dinero se queda como está, y no se cuenta como nota', async () => {
    await escenaCompleta(db, studio);
    await aMano(sql`update refund set note = 'Se devolvió desde la pasarela, por fuera del sistema.'`);
    await aMano(sql`update money_review set review_note = 'Se devolvió desde Conekta.'`);
    expect((await plan(true)).seBorra.notas).toBe(0);
    await borrar();
    expect((await db.select().from(refund))[0].note).toBe('Se devolvió desde la pasarela, por fuera del sistema.');
    expect((await db.select().from(moneyReview))[0].reviewNote).toBe('Se devolvió desde Conekta.');
  });

  it('la nota del pago de otra que solo trae su correo no es de su dinero: se queda y se manda leer', async () => {
    await escenaCompleta(db, studio);
    const otra = await makeStudent(db, 'Renata');
    const c = await compraDePrueba(db, { studentId: otra, now: AHORA });
    await pagarCompraDePrueba(db, c, AHORA);
    const gatewayEventId = await avisoGuardadoDePrueba(db, { proveedor: 'conekta', eventoId: 'evt_otra', raw: { type: 'order.paid', de: ELLA.email }, processedAt: AHORA, result: 'no_cuadra', paymentId: c.paymentId });
    const [m] = await db.insert(moneyReview).values({ kind: 'aviso_no_cuadra', causeId: gatewayEventId, gatewayEventId, reviewedBy: 'alguien', reviewedAt: AHORA, reviewNote: 'Renata pagó con el correo de Xiomara' }).returning();
    await db.insert(auditLog).values({ action: 'por_revisar.revisado', entity: 'por_revisar', entityId: m.id, summary: 'Revisó el aviso de la pasarela: Renata pagó con el correo de Xiomara' });
    const r = await borrar();
    expect(r!.porLeer).toContainEqual({ que: 'La nota de «Ya lo revisé» de un pago de otra persona (también está en la bitácora)', cuando: 'Dom 20 dic' });
    expect((await db.select().from(moneyReview).where(eq(moneyReview.id, m.id)))[0].reviewNote).toBe('Renata pagó con el correo de Alumna borrada');
    expect((await db.select().from(auditLog).where(eq(auditLog.entityId, m.id)))[0].summary).toBe('Revisó el aviso de la pasarela: Renata pagó con el correo de Alumna borrada');
  });

  it('una nota de su dinero escrita después del seco también cambia el código', async () => {
    await escenaCompleta(db, studio);
    const { codigo } = await plan(true);
    await aMano(sql`update cash_movement set note = 'algo'`);
    await expect(borrarAlumna(db, { correo: ELLA.email, codigo, renuncia: true }, AHORA)).rejects.toThrow('Algo cambió');
  });

  it('una nota escrita después del seco cambia el código: se vuelve a leer la lista', async () => {
    const e = await escenaCompleta(db, studio);
    const { codigo } = await plan(true);
    await db.update(classSession).set({ staffNote: 'algo' }).where(eq(classSession.id, e.hoy));
    await expect(borrarAlumna(db, { correo: ELLA.email, codigo, renuncia: true }, AHORA)).rejects.toThrow('Algo cambió');
  });

  it('en una clase con otra que se llama igual, escrita de otra manera, no se toca su nota', async () => {
    const e = await escenaCompleta(db, studio);
    const otra = await makeStudent(db, 'xiómara');
    await grantPackage(db, SISTEMA, { studentId: otra, typeKey: '12' }, AHORA);
    await book(db, alumna(otra), { studentId: otra, classId: e.lunes }, AHORA);
    expect((await borrar())!.notasPorRevisar).toEqual(['Mar 22 dic · 8:00 AM']);
    expect((await db.select().from(classSession).where(eq(classSession.id, e.lunes)))[0].staffNote).toBe('Traer liga para Xiomara');
  });
});

describe('avisos de dinero sin pago ligado', () => {
  const recibido = at('2026-12-19', '18:30');
  const suelto = (o: Partial<Parameters<typeof avisoGuardadoDePrueba>[1]> = {}) =>
    avisoGuardadoDePrueba(db, { tipo: 'cobro.pagado', proveedor: 'conekta', eventoId: 'evt_ajeno1', raw: { id: 'evt_ajeno1', type: 'order.paid', data: { object: { id: 'ord_ajena' } } }, receivedAt: recibido, ...o });
  beforeEach(async () => {
    const id = await makeStudent(db, 'Ana');
    await db.update(student).set(ELLA).where(eq(student.id, id));
  });

  it('se listan con su id de Conekta, su tipo y su hora; no detienen, y uno nuevo cambia el código', async () => {
    const antes = await plan();
    expect(antes.avisosSueltos).toEqual([]);
    await suelto();
    const p = await plan();
    expect(p.avisosSueltos).toEqual([{ id: 'evt_ajeno1', tipo: 'order.paid', cuando: 'Sáb 19 dic · 6:30 PM' }]);
    expect(p.detiene).toEqual([]);
    await expect(borrarAlumna(db, { correo: ELLA.email, codigo: antes.codigo }, AHORA)).rejects.toThrow('Algo cambió');
    expect(await borrar(false)).not.toBeNull();
  });

  it('también el que ya se procesó y sigue en «Por revisar»; revisado, ya no', async () => {
    const gatewayEventId = await suelto({ processedAt: AHORA, result: 'no_cuadra' });
    expect((await plan()).avisosSueltos).toEqual([]);
    const [m] = await db.insert(moneyReview).values({ kind: 'aviso_no_cuadra', causeId: gatewayEventId, gatewayEventId }).returning();
    expect((await plan()).avisosSueltos).toHaveLength(1);
    await db.update(moneyReview).set({ reviewedBy: 'alguien', reviewedAt: AHORA, reviewNote: 'listo' }).where(eq(moneyReview.id, m.id));
    expect((await plan()).avisosSueltos).toEqual([]);
  });

  it('ni la prueba del webhook, ni el simulado, ni el que ya se sabe que es suyo (ese sí la detiene)', async () => {
    await suelto({ eventoId: 'a', tipo: 'otro', raw: { type: 'webhook_ping' } });
    await suelto({ eventoId: 'b', proveedor: 'simulado' });
    expect((await plan()).avisosSueltos).toEqual([]);
    await suelto({ eventoId: 'c', raw: { type: 'order.paid', de: ELLA.email } });
    const p = await plan();
    expect(p.avisosSueltos).toEqual([]);
    expect(p.detiene.join()).toMatch(/1 aviso de la pasarela/);
  });

  it('un id o un tipo que no tienen la forma de Conekta no se imprimen: podrían traer algo de alguien', async () => {
    const id = await suelto({ eventoId: 'Xiomara Zarzuela', raw: { type: 'de xiomara@ejemplo.com' } });
    expect((await plan()).avisosSueltos).toEqual([{ id, tipo: 'cobro.pagado', cuando: 'Sáb 19 dic · 6:30 PM' }]);
  });
});

describe('buscarRestos sin mirar acentos ni mayúsculas', () => {
  it.each(['Prima de Sofía Pérez', 'prima de SOFIA  PÉREZ', 'Prima de Sofi\u0301a Pe\u0301rez'])('encuentra su nombre en «%s»', async (text) => {
    const otra = await makeStudent(db, 'Renata');
    await db.insert(studentNote).values({ studentId: otra, text });
    for (const nombre of ['Sofia Perez', 'Sofía Pérez']) {
      expect(await buscarRestos(db, { correo: 'sofia@ejemplo.mx', telefono: null, nombre })).toEqual([{ tabla: 'student_note', columna: 'text', que: 'nombre', n: 1 }]);
    }
  });
  it('dice qué se buscó: sin celular o sin apellido, eso no', () => {
    expect(queSeBusca({ telefono: ELLA.phone, nombre: 'Ana López' })).toEqual(['correo', 'celular', 'nombre']);
    expect(queSeBusca({ telefono: null, nombre: 'Ana' })).toEqual(['correo']);
  });
});

it('lo que escribe la app en sus movimientos no cambia, aunque una palabra suya se parezca', async () => {
  const e = await escenaCompleta(db, studio);
  await db.update(student).set({ name: 'Deshizo' }).where(eq(student.id, e.id));
  const duena = await makeEquipo(db, 'duena');
  await ajustarPaquete(db, duena, { studentId: e.id, packageId: e.caja.packageId, quedan: 8, motivo: 'otro' }, AHORA);
  const [a] = await db.select().from(packageAdjustment).where(eq(packageAdjustment.studentId, e.id));
  await deshacerCambio(db, duena, { studentId: e.id, adjustmentId: a.id }, AHORA);
  await borrar();
  expect((await db.select().from(creditMovement)).map((m) => m.note)).toContain('Se deshizo');
});

describe('loQueQuedo: la comprobación de después, por su id', () => {
  it('limpia no dice nada; cada cosa que vuelva, la dice sin decir qué trae', async () => {
    const e = await escenaCompleta(db, studio);
    expect(await loQueQuedo(db, e.id)).not.toEqual([]);
    await borrar();
    expect(await loQueQuedo(db, e.id)).toEqual([]);
    await db.transaction(async (tx) => {
      await tx.execute(sql`set local session_replication_role = replica`);
      await tx.execute(sql`update refund set note = 'está enferma'`);
    });
    expect(await loQueQuedo(db, e.id)).toEqual(['1 nota de su dinero.']);
    await db.transaction(async (tx) => {
      await tx.execute(sql`set local session_replication_role = replica`);
      await tx.execute(sql`update refund set note = '[borrado]'`);
    });

    // Como quedaría si algo se guardara a la vez: la fila activa un momento, para poder escribir su salud.
    await db.update(student).set({ active: true }).where(eq(student.id, e.id));
    await saveHealth(db, e.id, { hasInjury: true, injury: 'SECRETOLESION', pregnant: false, consent: true }, AHORA);
    await db.insert(studentNote).values({ studentId: e.id, text: 'SECRETONOTA' });
    await db.insert(studentAccount).values({ id: 'c', accountId: 'c', providerId: 'google', userId: e.id });
    await db.insert(studentSession).values({ id: 's', token: 't', userId: e.id, expiresAt: at('2027-01-20', '10:00') });
    await db.insert(pushSubscription).values({ studentId: e.id, sessionId: 's', endpoint: 'https://push.ejemplo/x', p256dh: 'k', auth: 'a' });
    await db.insert(studentNotification).values({ studentId: e.id, kind: 'clase_cancelada', title: 'Hola', href: '/', dedupeKey: 'x' });
    await db.update(student).set({ name: 'Xiomara', phone: ELLA.phone, emergencyName: 'Tránsito' }).where(eq(student.id, e.id));
    const quedo = await loQueQuedo(db, e.id);
    expect(quedo).toEqual([
      'Lo de su salud.', 'La nota del equipo.', '1 sesión abierta.', '1 forma de entrar (contraseña o Google).', '1 aparato con avisos.', '1 aviso.',
      'En su fila: su nombre, su celular, su contacto de emergencia, la cuenta activa y si ya llenó su salud.',
    ]);
    expect(quedo.join(' ')).not.toMatch(/SECRETO|Xiomara|998/);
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

it('sus avisos de «Conekta no acepta su correo» se van de la campana del equipo; los de otra alumna y los demás, no (Parte zk)', async () => {
  const e = await escenaCompleta(db, studio);
  const otra = await makeStudent(db, 'Regina');
  const { id: recepcion } = await makeEquipo(db, 'recepcion');
  for (const studentId of [e.id, otra]) await avisarCorreoNoAceptado(db, { studentId, createdAt: AHORA }, AHORA);
  await notifyUsers(db, [recepcion], { message: 'Otro aviso', href: `/panel/alumnas?alumna=${e.id}`, refId: e.id });
  await borrar();
  expect((await db.select({ message: notification.message }).from(notification).where(eq(notification.userId, recepcion))).map((n) => n.message).sort()).toEqual([
    'Otro aviso',
    'Regina no pudo pagar en línea: Conekta no acepta su correo',
  ]);
});
