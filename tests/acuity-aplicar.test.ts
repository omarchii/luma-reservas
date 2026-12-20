import { randomUUID } from 'node:crypto';
import { and, asc, eq, sql } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import {
  acuityImportBooking, acuityImportPackage, acuityImportRun, acuityImportStudent, auditLog, booking, classSession, creditMovement,
  payment, reformer, sale, saleLine, setting, student, studentNotification, studentPackage, studentSession, waitlistEntry,
} from '@/db/schema';
import { createAlumnaAuth, ALUMNA_AUTH_PATH } from '@/lib/alumna-auth';
import { aplicarPlan, saldoEsperado, ultimaFecha, type GanchosDePrueba, type OpcionesAplicar } from '@/lib/acuity/aplicar';
import { cuadrar, xid8Desde } from '@/lib/acuity/cuadre';
import { ErrorAcuity } from '@/lib/acuity/errores';
import type { DatosAcuity } from '@/lib/acuity/formato';
import { fotoDeLaBase } from '@/lib/acuity/foto';
import { ACUITY_DESCUENTA_AL_RESERVAR, type PaquetePlan } from '@/lib/acuity/paquetes';
import { armarPlan, correosDeLosDatos, type Plan, type ReservaPlan } from '@/lib/acuity/plan';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { markAttendance } from '@/lib/booking/attendance';
import { closeFinishedClasses, expireOffers, sendExpiryNotices, sendReminders } from '@/lib/booking/clock';
import { loadPackages, notifyStudent } from '@/lib/booking/core';
import { notices } from '@/lib/booking/notices';
import { grantPackage } from '@/lib/booking/packages';
import { invariantesReservas } from '@/lib/booking/invariantes';
import { BOOKING_RULES_KEY, DEFAULT_BOOKING_RULES } from '@/lib/booking/rules';
import { historialAlumna } from '@/lib/equipo/historial';
import { addDays } from '@/lib/booking/time';
import { readState } from '@/lib/system-state';
import { ESCENA, EXPORTADO_EL, TIPOS_DE_PRUEBA, datosDeEscena, escenaAcuity, type Escena } from './helpers/acuity';
import { SISTEMA, alumna, at, idDeAlumna } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { tipoId } from './helpers/dinero-filas';
import { makeEquipo } from './helpers/equipo';

/*
 * La corrida real del importador de Acuity (plan, T9 paso 1, y apéndice R). Cada prueba con su base: la escena de
 * `escenaAcuity` (cuatro alumnas de Acuity, una ya en LÜMA, y la clase de A-1 con un solo lugar). Datos inventados.
 */

const emailSpy = vi.hoisted(() => vi.fn(async (msg: { to: string; subject: string; text: string }) => { void msg; }));
vi.mock('@/lib/email', () => ({ sendEmail: emailSpy }));

const { corte, ahora } = ESCENA;
let db: Db;
let escena: Escena;
/** [ABIERTO-4]: la fórmula con que el seco arma el plan; las pruebas de la otra fórmula la cambian (y la pasan a aplicar). */
let descuenta = ACUITY_DESCUENTA_AL_RESERVAR;

async function seco(datos: DatosAcuity = datosDeEscena(), now: Date = ahora): Promise<Plan> {
  const foto = await fotoDeLaBase(db, correosDeLosDatos(datos), corte, ultimaFecha(datos, corte), now);
  return armarPlan(datos, foto, { corte, exportHora: EXPORTADO_EL, descuentaAlReservar: descuenta });
}
const aplicar = (datos: DatosAcuity, plan: Plan, extra: Partial<OpcionesAplicar> = {}, ganchos?: GanchosDePrueba) =>
  aplicarPlan(db, datos, { corte, exportHora: EXPORTADO_EL, planHash: plan.hash, planSeco: plan, ...extra }, ahora, ganchos);

/** Cuántas filas hay en cada tabla que la corrida podría tocar, y hasta dónde hay clases: «nada cambió» si es igual. */
async function huella() {
  const n = async (tabla: string) => ((await db.execute(sql.raw(`select count(*)::int as n from ${tabla}`))).rows[0] as { n: number }).n;
  const tablas = ['student', 'student_package', 'credit_movement', 'booking', 'class_session', 'waitlist_entry', 'student_notification', 'audit_log', 'sale', 'payment', 'acuity_import_run', 'acuity_import_student', 'acuity_import_package', 'acuity_import_booking'];
  const out: Record<string, unknown> = {};
  for (const t of tablas) out[t] = await n(t);
  out.clasesHasta = await readState<string>(db, 'reservas.clases_hasta');
  return out;
}

const idDe = async (email: string) => (await db.select({ id: student.id }).from(student).where(eq(student.email, email)))[0]?.id;
const errorDe = async (p: Promise<unknown>): Promise<ErrorAcuity> => {
  const err = await p.then(() => null, (e: unknown) => e);
  expect(err).toBeInstanceOf(ErrorAcuity);
  return err as ErrorAcuity;
};

beforeAll(() => {
  process.env.ALUMNA_HOST = 'reservas.localhost:3000';
});

beforeEach(async () => {
  descuenta = ACUITY_DESCUENTA_AL_RESERVAR;
  db = await createTestDb();
  escena = await escenaAcuity(db);
});

describe('aplicar el plan del seco', () => {
  it('1: escribe el plan, cuadra y cada alumna cumple los invariantes', async () => {
    const plan = await seco();
    expect(plan.pendientes).toEqual([]);
    const r = await aplicar(datosDeEscena(), plan);
    expect(r).toMatchObject({ creadas: 3, existentes: 1, paquetes: 4, entraron: 4, noEntraron: 1 });
    expect(await cuadrar(db, r.runId)).toEqual([]);

    const nueva = await idDe('nueva@ejemplo.mx');
    const [p1] = await loadPackages(db, nueva);
    expect(p1).toMatchObject({ classes: 7, balance: 5, expiresOn: '2027-01-31' });
    const suyas = await db.select({ status: booking.status, packageId: booking.packageId }).from(booking).where(eq(booking.studentId, nueva));
    expect(suyas).toEqual([
      { status: 'reservada', packageId: p1.id },
      { status: 'reservada', packageId: p1.id },
    ]);

    const [p3] = await loadPackages(db, await idDe('sinclase@ejemplo.mx'));
    expect(p3.balance).toBe(3 + 1); // R + la de sin_clase
    const [suelta] = await loadPackages(db, await idDe('suelta@ejemplo.mx'));
    expect(suelta).toMatchObject({ classes: 1, balance: 0 });
    const [ilimitado] = await loadPackages(db, escena.eva);
    expect(ilimitado).toMatchObject({ classes: null, balance: 0 });

    for (const email of ['nueva@ejemplo.mx', 'eva@ejemplo.mx', 'sinclase@ejemplo.mx', 'suelta@ejemplo.mx']) {
      expect(await invariantesReservas(db, await idDe(email), ahora)).toEqual([]);
    }
    const rastro = await db.select({ acuityId: acuityImportBooking.acuityId, outcome: acuityImportBooking.outcome, reason: acuityImportBooking.reason }).from(acuityImportBooking).orderBy(asc(acuityImportBooking.acuityId));
    expect(rastro).toEqual([
      { acuityId: 'A-1', outcome: 'entro', reason: null },
      { acuityId: 'A-2', outcome: 'entro', reason: null },
      { acuityId: 'A-3', outcome: 'entro', reason: null },
      { acuityId: 'A-4', outcome: 'no_entro', reason: 'sin_clase' },
      { acuityId: 'A-5', outcome: 'entro', reason: null },
    ]);
    const esperados = await db.select({ code: acuityImportPackage.code, expectedBalance: acuityImportPackage.expectedBalance }).from(acuityImportPackage).orderBy(asc(acuityImportPackage.code));
    expect(esperados).toEqual([
      { code: 'P-1', expectedBalance: 5 },
      { code: 'P-2', expectedBalance: 0 },
      { code: 'P-3', expectedBalance: 4 },
      { code: 'suelta:A-5', expectedBalance: 0 },
    ]);
  });

  it('2: sin avisos, bitácora, ventas ni pagos', async () => {
    const leer = async () => ({
      avisos: await db.select().from(studentNotification),
      bitacora: await db.select().from(auditLog),
      ventas: await db.select().from(sale),
      pagos: await db.select().from(payment),
    });
    const antes = await leer();
    await aplicar(datosDeEscena(), await seco());
    expect(await leer()).toEqual(antes);
  });

  it('3: crea las clases después de clases_hasta y lo deja en la fecha de la última reserva', async () => {
    await aplicar(datosDeEscena(), await seco());
    const del12 = await db.select({ id: classSession.id }).from(classSession).where(eq(classSession.localDate, '2027-01-12'));
    expect(del12).toHaveLength(2);
    expect(await readState<string>(db, 'reservas.clases_hasta')).toBe('2027-01-12');
  });

  it('4: el mismo plan dos veces no se aplica, y dice la corrida (para el cuadre) y dónde quedó su resultado', async () => {
    const plan = await seco();
    const { runId } = await aplicar(datosDeEscena(), plan);
    const antes = await huella();
    const err = await errorDe(aplicar(datosDeEscena(), plan, { carpeta: 'D:\\acuity\\corte' }));
    expect(err.lista).toEqual([
      `Esta corrida ya se aplicó el 29 de diciembre a las 10:00 PM (hora de Cancún): corrida ${runId}.`,
      'Su resultado es aplicado-20261229-2200.md, dentro del informe-… con que se aplicó, en D:\\acuity\\corte.',
      `Para cuadrarla: pnpm acuity:cuadre --corrida ${runId}. No la vuelvas a correr.`,
    ]);
    expect(await huella()).toEqual(antes);
    // Sin carpeta (otra forma de llamarla), el renglón del resultado no dice dónde.
    expect((await errorDe(aplicar(datosDeEscena(), plan))).lista[1]).toBe('Su resultado es aplicado-20261229-2200.md, dentro del informe-… con que se aplicó.');
  });

  it('5: si otra alumna toma el último lugar entre el seco y aplicar, se detiene y dice qué cambió', async () => {
    const plan = await seco();
    const otra = idDeAlumna();
    await db.insert(student).values({ id: otra, name: 'Otra', email: 'otra@ejemplo.mx' });
    await grantPackage(db, SISTEMA, { studentId: otra, typeKey: '12' }, ahora);
    await book(db, SISTEMA, { studentId: otra, classId: escena.claseLlenaId }, ahora);
    const antes = await huella();
    const err = await errorDe(aplicar(datosDeEscena(), plan));
    expect(err.lista[0]).toBe('El plan cambió desde el seco:');
    expect(err.lista.slice(1).join('\n')).toMatch(/La reserva A-1 de nueva@ejemplo\.mx .*entraba, ahora no entra \(llena\)/);
    expect(await huella()).toEqual(antes);
  });

  it('6: con un pendiente no se aplica', async () => {
    const datos = datosDeEscena();
    datos.paquetes.push({ codigo: 'P-9', correo: 'nueva@ejemplo.mx', nombreDeQuien: 'Nora Nueva', producto: 'Paquete raro', restantes: 2, venceEl: '2027-02-28', compradoEl: '2026-12-01', tipos: ['Reformer grupal'], fila: 9 });
    const plan = await seco(datos);
    expect(plan.pendientes).toHaveLength(1);
    const antes = await huella();
    const err = await errorDe(aplicar(datos, plan));
    expect(err.lista).toEqual(['Hay 1 pendiente: resuélvelo en mapa-paquetes.csv y vuelve a correr el seco (qué hacer con cada uno: pendientes.csv del informe).']);
    expect(await huella()).toEqual(antes);
  });

  it('7: un error a media corrida no deja nada escrito', async () => {
    const plan = await seco();
    const antes = await huella();
    await expect(aplicar(datosDeEscena(), plan, {}, { fallarEn: 3 })).rejects.toThrow('Falla de prueba en la reserva 3');
    expect(await huella()).toEqual(antes);
  });

  it('8: un cuadre que falla deshace todo', async () => {
    const plan = await seco();
    const antes = await huella();
    const err = await errorDe(aplicar(datosDeEscena(), plan, {}, { alterarCuadre: true }));
    expect(err.lista[0]).toBe('No cuadra:');
    expect(err.lista).toContain('Paquete P-1 (nueva@ejemplo.mx): saldo 5, debía 6');
    expect(await huella()).toEqual(antes);
  });

  it('9: la alumna existente conserva su nombre y su teléfono', async () => {
    await aplicar(datosDeEscena(), await seco());
    const [eva] = await db.select({ name: student.name, lastName: student.lastName, phone: student.phone }).from(student).where(eq(student.id, escena.eva));
    expect(eva).toEqual({ name: 'Eva', lastName: 'Existente', phone: '+52 998 000 1111' });
    const tocadas = await db.select({ email: acuityImportStudent.email, created: acuityImportStudent.created }).from(acuityImportStudent).orderBy(asc(acuityImportStudent.email));
    expect(tocadas).toEqual([
      { email: 'eva@ejemplo.mx', created: false },
      { email: 'nueva@ejemplo.mx', created: true },
      { email: 'sinclase@ejemplo.mx', created: true },
      { email: 'suelta@ejemplo.mx', created: true },
    ]);
    const [nueva] = await db.select({ name: student.name, lastName: student.lastName, phone: student.phone, emailVerified: student.emailVerified }).from(student).where(eq(student.email, 'nueva@ejemplo.mx'));
    expect(nueva).toEqual({ name: 'Nora', lastName: 'Nueva', phone: '+52 998 111 2222', emailVerified: false });
  });

  it('10: la nueva entra después con código a la misma cuenta y ve su saldo', async () => {
    const r = await aplicar(datosDeEscena(), await seco());
    expect(await cuadrar(db, r.runId)).toEqual([]);
    const nueva = await idDe('nueva@ejemplo.mx');
    const auth = createAlumnaAuth(db);
    const post = (path: string, body: unknown) =>
      auth.handler(new Request(`http://reservas.localhost:3000${ALUMNA_AUTH_PATH}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'http://reservas.localhost:3000', 'x-real-ip': '10.9.9.9' }, body: JSON.stringify(body) }));
    expect((await post('/email-otp/send-verification-otp', { email: 'nueva@ejemplo.mx', type: 'sign-in' })).status).toBe(200);
    const code = emailSpy.mock.calls.at(-1)![0].text.match(/\b\d{6}\b/)![0];
    expect((await post('/sign-in/email-otp', { email: 'nueva@ejemplo.mx', otp: code })).status).toBe(200);
    const sesiones = await db.select({ userId: studentSession.userId }).from(studentSession);
    expect(sesiones).toEqual([{ userId: nueva }]);
    expect(await db.select({ id: student.id }).from(student).where(eq(student.email, 'nueva@ejemplo.mx'))).toHaveLength(1);
    expect((await loadPackages(db, nueva))[0].balance).toBe(5);
    // Punto 8 del cuadre suelto: entrar a la app ya es usarla.
    expect(await cuadrar(db, r.runId)).toEqual(['Alumna nueva@ejemplo.mx: entró a la app después de la corrida']);
  });

  it('11: el historial de la nueva dice «El estudio le dio 7 clases» (R + N, R20), sin texto nuevo', async () => {
    await aplicar(datosDeEscena(), await seco());
    const duena = await makeEquipo(db, 'duena');
    const h = await historialAlumna(db, duena, await idDe('nueva@ejemplo.mx'), ahora);
    const altas = h.filter((x) => x.tipo === 'paquete');
    expect(altas.map((x) => x.titulo)).toEqual(['El estudio le dio 7 clases']);
    expect(h.filter((x) => x.tipo !== 'paquete').every((x) => x.tipo === 'reserva')).toBe(true);
  });
});

describe('aplicar: saldos y cuentas (apéndice R y decisiones del 2026-12-20)', () => {
  it('un Ilimitado con una reserva que no entra cuadra en 0 (R4)', async () => {
    const datos = datosDeEscena();
    datos.reservas.push({ ...datos.reservas[2], idAcuity: 'A-6', hora: '18:00', reservadaEl: '2026-12-26T10:00:00-05:00' });
    const plan = await seco(datos);
    expect(plan.reservas.find((r) => r.idAcuity === 'A-6')).toMatchObject({ entra: false, motivo: 'regla_del_paquete', codigo: 'P-2' });
    const r = await aplicar(datos, plan);
    expect(await cuadrar(db, r.runId)).toEqual([]);
    const [p2] = await db.select({ expectedBalance: acuityImportPackage.expectedBalance, packageId: acuityImportPackage.packageId }).from(acuityImportPackage).where(eq(acuityImportPackage.code, 'P-2'));
    expect(p2.expectedBalance).toBe(0);
    const [a6] = await db.select().from(acuityImportBooking).where(eq(acuityImportBooking.acuityId, 'A-6'));
    expect(a6).toMatchObject({ outcome: 'no_entro', reason: 'regla_del_paquete', studentId: escena.eva, packageId: p2.packageId, bookingId: null });
  });

  it('student_id: la cuenta con no_traer lo lleva en su reserva; la sin pago y sin cuenta va sin él', async () => {
    const datos = datosDeEscena();
    datos.decisiones.push({ caso: 'cuenta_existente', correo: 'eva@ejemplo.mx', decision: 'no_traer' });
    datos.clientas.push({ correo: 'sinpago@ejemplo.mx', nombre: 'Pita', apellido: 'Sinpago', telefono: '998 999 0000', fila: 9 });
    datos.reservas.push({ ...datos.reservas[0], idAcuity: 'A-7', correo: 'sinpago@ejemplo.mx', nombre: 'Pita', codigo: '', fecha: '2027-01-05', hora: '18:00' });
    const plan = await seco(datos);
    expect(plan.pendientes).toEqual([]);
    const r = await aplicar(datos, plan);
    expect(await cuadrar(db, r.runId)).toEqual([]);
    const filas = await db.select({ acuityId: acuityImportBooking.acuityId, studentId: acuityImportBooking.studentId, reason: acuityImportBooking.reason }).from(acuityImportBooking).orderBy(asc(acuityImportBooking.acuityId));
    expect(filas.find((x) => x.acuityId === 'A-3')).toEqual({ acuityId: 'A-3', studentId: escena.eva, reason: 'cuenta_no_traida' });
    expect(filas.find((x) => x.acuityId === 'A-7')).toEqual({ acuityId: 'A-7', studentId: null, reason: 'sin_pago' });
    expect(await idDe('sinpago@ejemplo.mx')).toBeUndefined();
    expect(await db.select().from(acuityImportStudent).where(eq(acuityImportStudent.studentId, escena.eva))).toEqual([]);
  });

  it('una cuenta que se desactiva entre el seco y aplicar da un ErrorAcuity que lo dice (R12)', async () => {
    const plan = await seco();
    await db.update(student).set({ active: false }).where(eq(student.id, escena.eva));
    const antes = await huella();
    const err = await errorDe(aplicar(datosDeEscena(), plan));
    expect(err.lista).toHaveLength(1);
    expect(err.lista[0]).toMatch(/^La cuenta de eva@ejemplo\.mx ya no se puede usar/);
    expect(await huella()).toEqual(antes);
  });

  it('la lista de espera: quien tenía un lugar apartado entra en ese reformer y sale de la fila (R25)', async () => {
    const [cl] = await db.select({ id: classSession.id }).from(classSession).where(eq(classSession.startsAt, at('2027-01-05', '08:00')));
    const apartado = escena.studio.reformers[2].id;
    await db.insert(waitlistEntry).values({ classId: cl.id, studentId: escena.eva, status: 'ofrecida', reformerId: apartado, offeredAt: ahora, offerExpiresAt: at('2026-12-30', '10:00') });
    const r = await aplicar(datosDeEscena(), await seco());
    expect(await cuadrar(db, r.runId)).toEqual([]);
    const [suya] = await db.select({ reformerId: booking.reformerId }).from(booking).where(eq(booking.studentId, escena.eva));
    expect(suya.reformerId).toBe(apartado);
    const fila = await db.select({ status: waitlistEntry.status }).from(waitlistEntry).where(eq(waitlistEntry.studentId, escena.eva));
    expect(fila).toEqual([{ status: 'aceptada' }]);
  });

  it('un código vencido antes del corte con una reserva desde el corte se trae con clases = N y vence el día de esa reserva (decisión del 2026-12-20)', async () => {
    const datos = datosDeEscena();
    datos.paquetes.push({ codigo: 'P-8', correo: 'nueva@ejemplo.mx', nombreDeQuien: 'Nora Nueva', producto: '8 clases', restantes: 4, venceEl: '2026-12-20', compradoEl: '2026-11-15', tipos: ['Reformer grupal'], fila: 8 });
    datos.reservas.push({ ...datos.reservas[0], idAcuity: 'A-8', fecha: '2027-01-06', hora: '18:00', codigo: 'P-8', reservadaEl: '2026-12-18T10:00:00-05:00' });
    const plan = await seco(datos);
    expect(plan.paquetes.find((x) => x.codigo === 'P-8')).toMatchObject({ restantes: 0, reservasDesdeCorte: 1, clases: 1, expiresOn: '2027-01-06' });
    expect(plan.reservas.find((r) => r.idAcuity === 'A-8')).toMatchObject({ entra: true, codigo: 'P-8' });
    const r = await aplicar(datos, plan);
    expect(await cuadrar(db, r.runId)).toEqual([]);
    const [p8] = await db.select({ packageId: acuityImportPackage.packageId, remaining: acuityImportPackage.remaining, expectedBalance: acuityImportPackage.expectedBalance }).from(acuityImportPackage).where(eq(acuityImportPackage.code, 'P-8'));
    expect(p8).toMatchObject({ remaining: 0, expectedBalance: 0 });
    const nueva = await idDe('nueva@ejemplo.mx');
    expect((await loadPackages(db, nueva)).find((x) => x.id === p8.packageId)).toMatchObject({ classes: 1, balance: 0, expiresOn: '2027-01-06' });
    const [a8] = await db.select({ packageId: booking.packageId }).from(acuityImportBooking).innerJoin(booking, eq(booking.id, acuityImportBooking.bookingId)).where(eq(acuityImportBooking.acuityId, 'A-8'));
    expect(a8.packageId).toBe(p8.packageId);
    expect(await invariantesReservas(db, nueva, ahora)).toEqual([]);
  });

  it('decisión A: la reserva de otra con el código vencido se anota codigo_ajeno sin paquete, no cuenta en el de la dueña y cuadra', async () => {
    const datos = datosDeEscena();
    datos.paquetes.push({ codigo: 'P-8', correo: 'nueva@ejemplo.mx', nombreDeQuien: 'Nora Nueva', producto: '8 clases', restantes: 4, venceEl: '2026-12-20', compradoEl: '2026-11-15', tipos: ['Reformer grupal'], fila: 8 });
    datos.reservas.push({ ...datos.reservas[0], idAcuity: 'A-8', fecha: '2027-01-06', hora: '18:00', codigo: 'P-8', reservadaEl: '2026-12-18T10:00:00-05:00' });
    const sara = datos.clientas.find((c) => c.correo === 'sinclase@ejemplo.mx')!;
    datos.reservas.push({
      ...datos.reservas[0], idAcuity: 'A-9', correo: sara.correo, nombre: sara.nombre, apellido: sara.apellido, telefono: sara.telefono,
      fecha: '2027-01-07', hora: '18:00', codigo: 'P-8', reservadaEl: '2026-12-18T11:00:00-05:00',
    });
    datos.decisiones.push({ caso: 'codigo', clave: 'P-8', decision: 'de_quien_compro', correo: null });
    const plan = await seco(datos);
    expect(plan.pendientes).toEqual([]);
    expect(plan.paquetes.find((x) => x.codigo === 'P-8')).toMatchObject({ reservasDesdeCorte: 1, clases: 1, expiresOn: '2027-01-06' });
    expect(plan.reservas.find((r) => r.idAcuity === 'A-9')).toMatchObject({ entra: false, motivo: 'codigo_ajeno', codigo: null });
    const r = await aplicar(datos, plan);
    expect(await cuadrar(db, r.runId)).toEqual([]);
    const [a9] = await db.select().from(acuityImportBooking).where(eq(acuityImportBooking.acuityId, 'A-9'));
    expect(a9).toMatchObject({ outcome: 'no_entro', reason: 'codigo_ajeno', packageId: null, bookingId: null, studentId: await idDe(sara.correo) });
    const [p8] = await db.select({ packageId: acuityImportPackage.packageId, expectedBalance: acuityImportPackage.expectedBalance }).from(acuityImportPackage).where(eq(acuityImportPackage.code, 'P-8'));
    expect(p8.expectedBalance).toBe(0);
    expect((await loadPackages(db, await idDe('nueva@ejemplo.mx'))).find((x) => x.id === p8.packageId)).toMatchObject({ classes: 1, balance: 0 });
  });

  it('la corrida anota su fórmula del saldo en los conteos', async () => {
    const r = await aplicar(datosDeEscena(), await seco());
    const [run] = await db.select({ conteos: acuityImportRun.conteos }).from(acuityImportRun).where(eq(acuityImportRun.id, r.runId));
    expect(run.conteos.descuenta_al_reservar).toBe(1);
  });

  it('el cuadre suelto ve un saldo que se movió después', async () => {
    const r = await aplicar(datosDeEscena(), await seco());
    const [p1] = await db.select({ id: studentPackage.id, studentId: studentPackage.studentId }).from(studentPackage).where(eq(studentPackage.name, '8 clases')).orderBy(asc(studentPackage.startsOn)).limit(1);
    await db.execute(sql`insert into credit_movement (package_id, student_id, delta, reason, actor_kind) values (${p1.id}, ${p1.studentId}, 1, 'ajuste', 'sistema')`);
    const fallas = await cuadrar(db, r.runId);
    expect(fallas.some((f) => /^Paquete P-1 \(nueva@ejemplo\.mx\): saldo 6, debía 5$/.test(f))).toBe(true);
  });
});

describe('saldoEsperado: las dos fórmulas de [ABIERTO-4] (decisión del usuario del 2026-12-20)', () => {
  const tipo8 = TIPOS_DE_PRUEBA[1];
  const paquete = (p: Partial<PaquetePlan>): PaquetePlan => ({
    codigo: 'P-1', correo: 'ana@ejemplo.mx', tipo: tipo8, nombre: '8 clases', restantes: 5, reservasDesdeCorte: 0, yaPaso: 0,
    clases: 5, startsOn: '2026-12-01', expiresOn: '2027-01-31', validityDays: 61, venceAcuity: '2027-01-31', producto: '8 clases', avisos: [], ...p,
  });
  const reserva = (id: string, entra: boolean, motivo: ReservaPlan['motivo'] = null, codigo: string | null = 'P-1'): ReservaPlan => ({
    idAcuity: id, correo: 'ana@ejemplo.mx', codigo, claseKey: id, fecha: '2027-01-04', hora: '08:00', horaLuma: '08:00', entra, motivo, cercanas: [], avisos: [],
  });
  const entran = (p: PaquetePlan, rs: ReservaPlan[]) => p.clases! - rs.filter((r) => r.codigo === p.codigo && r.entra).length;

  it('con true: R + las que no entraron con su código, incluida codigo_ajeno y sin ya_paso; igual a clases − las que entran', () => {
    const rs = [reserva('A-1', true), reserva('A-2', false, 'codigo_ajeno'), reserva('A-3', false, 'llena'), reserva('A-4', false, 'ya_paso'), reserva('A-5', false, 'sin_pago', null)];
    const p = paquete({ restantes: 5, reservasDesdeCorte: 4, yaPaso: 1, clases: 5 + 4 - 1 });
    expect(saldoEsperado(p, rs, true)).toBe(5 + 2);
    expect(saldoEsperado(p, rs, true)).toBe(entran(p, rs));
  });

  it('con false: las clases del paquete menos las que entraron', () => {
    const rs = [reserva('A-1', true), reserva('A-2', false, 'llena')];
    const p = paquete({ restantes: 5, reservasDesdeCorte: 2, clases: 5 });
    expect(saldoEsperado(p, rs, false)).toBe(4);
  });

  it('el Ilimitado da 0 con las dos; la suelta tiene R = 0 y N = 1', () => {
    const ilimitado = paquete({ tipo: TIPOS_DE_PRUEBA[3], restantes: null, clases: null, reservasDesdeCorte: 2 });
    const rs = [reserva('A-1', true), reserva('A-2', false, 'regla_del_paquete')];
    expect(saldoEsperado(ilimitado, rs, true)).toBe(0);
    expect(saldoEsperado(ilimitado, rs, false)).toBe(0);
    const suelta = paquete({ codigo: 'suelta:A-1', tipo: TIPOS_DE_PRUEBA[0], restantes: 0, reservasDesdeCorte: 1, clases: 1 });
    expect(saldoEsperado(suelta, [reserva('A-1', false, 'llena', 'suelta:A-1')], true)).toBe(1);
    expect(saldoEsperado(suelta, [reserva('A-1', true, null, 'suelta:A-1')], true)).toBe(0);
  });

  it('en la escena, con true, cada paquete de clases da lo mismo que «clases − las que entran»', async () => {
    const plan = await seco();
    for (const p of plan.paquetes.filter((x) => x.clases !== null)) expect(saldoEsperado(p, plan.reservas, true)).toBe(entran(p, plan.reservas));
  });
});

describe('el cuadre ve lo que pasó en la transacción (revisión de T9)', () => {
  /** El id de una alumna importada, ya dentro de la transacción de la corrida. */
  const importada = async (tx: Parameters<NonNullable<GanchosDePrueba['antesDelCuadre']>>[0], runId: string, email: string) =>
    (await tx.select({ id: acuityImportStudent.studentId }).from(acuityImportStudent).where(and(eq(acuityImportStudent.runId, runId), eq(acuityImportStudent.email, email))))[0].id;

  it('punto 6: un aviso a una importada dentro de la corrida deshace todo', async () => {
    const plan = await seco();
    const antes = await huella();
    const err = await errorDe(
      aplicar(datosDeEscena(), plan, {}, {
        antesDelCuadre: async (tx, runId) => {
          await notifyStudent(tx, await importada(tx, runId, 'nueva@ejemplo.mx'), notices.meta(5, null));
        },
      }),
    );
    expect(err.lista[0]).toBe('No cuadra:');
    expect(err.lista).toContain('Alumna nueva@ejemplo.mx: recibió 1 aviso en la corrida');
    expect(await huella()).toEqual(antes);
  });

  it('punto 6: también uno con la hora real de la base (horaReal, como avisarATodas)', async () => {
    const plan = await seco();
    const antes = await huella();
    const err = await errorDe(
      aplicar(datosDeEscena(), plan, {}, {
        antesDelCuadre: async (tx, runId) => {
          await tx.execute(sql`select pg_sleep(0.01)`); // que clock_timestamp() ya no sea la hora del alta
          await notifyStudent(tx, await importada(tx, runId, 'eva@ejemplo.mx'), notices.meta(5, null), { horaReal: true });
        },
      }),
    );
    expect(err.lista).toContain('Alumna eva@ejemplo.mx: recibió 1 aviso en la corrida');
    expect(await huella()).toEqual(antes);
  });

  it('punto 7: una venta de una importada dentro de la corrida, con la hora de la base, deshace todo', async () => {
    const plan = await seco();
    const antes = await huella();
    const err = await errorDe(
      aplicar(datosDeEscena(), plan, {}, {
        antesDelCuadre: async (tx, runId) => {
          await tx.insert(sale).values({
            id: randomUUID(), studentId: await importada(tx, runId, 'nueva@ejemplo.mx'), channel: 'en_linea', status: 'abierta', termsVersion: '2026-10',
            listTotalCents: 25000, discountCents: 0, totalCents: 25000, cortesia: false, expiresAt: new Date(ahora.getTime() + 30 * 60_000),
            createdAt: sql`clock_timestamp()` as unknown as Date,
          });
        },
      }),
    );
    expect(err.lista).toContain('Alumna nueva@ejemplo.mx: tiene una venta nueva');
    expect(await huella()).toEqual(antes);
  });

  it('puntos 6 y 7: un aviso y una venta de otra transacción (ya confirmada) no detienen la corrida, aunque su hora caiga dentro', async () => {
    // En PGlite no hay dos conexiones: la otra transacción se confirma antes, con una hora que cae dentro de la corrida.
    // Con dos conexiones de verdad, durante la corrida, lo prueba tests/pg/acuity-aplicar.pg.test.ts.
    const despues = new Date('2099-01-01T12:00:00Z');
    await db.insert(studentNotification).values({ studentId: escena.eva, ...notices.meta(5, null), createdAt: despues });
    await db.transaction(async (tx) => {
      const saleId = randomUUID();
      await tx.insert(sale).values({
        id: saleId, studentId: escena.eva, channel: 'en_linea', status: 'abierta', termsVersion: '2026-10', listTotalCents: 25000, discountCents: 0, totalCents: 25000,
        cortesia: false, expiresAt: new Date(despues.getTime() + 30 * 60_000), createdAt: despues,
      });
      await tx.insert(saleLine).values({
        saleId, position: 1, kind: 'paquete', packageTypeId: await tipoId(tx, '12'), name: '12 clases', classes: 12, validityDays: 30, isTrial: false,
        listPriceCents: 25000, discountCents: 0, totalCents: 25000, cortesia: false,
      });
      await tx.insert(payment).values({ saleId, method: 'en_linea', amountCents: 25000, status: 'pendiente', provider: 'simulado', createdAt: despues });
    });
    const r = await aplicar(datosDeEscena(), await seco());
    expect(r.entraron).toBeGreaterThan(0);
  });

  it('punto 6: un aviso dentro de un savepoint de la corrida también la deshace', async () => {
    const plan = await seco();
    const antes = await huella();
    const err = await errorDe(
      aplicar(datosDeEscena(), plan, {}, {
        antesDelCuadre: async (tx, runId) => {
          const id = await importada(tx, runId, 'nueva@ejemplo.mx');
          await tx.transaction(async (sp) => {
            await notifyStudent(sp, id, notices.meta(5, null));
          });
        },
      }),
    );
    expect(err.lista).toContain('Alumna nueva@ejemplo.mx: recibió 1 aviso en la corrida');
    expect(await huella()).toEqual(antes);
  });

  it('punto 3: una reserva que quedó en otra clase que la de su claseKey deshace todo', async () => {
    const plan = await seco();
    const antes = await huella();
    const err = await errorDe(
      aplicar(datosDeEscena(), plan, {}, {
        antesDelCuadre: async (tx, runId) => {
          const [b] = await tx
            .select({ classId: booking.classId })
            .from(acuityImportBooking)
            .innerJoin(booking, eq(booking.id, acuityImportBooking.bookingId))
            .where(and(eq(acuityImportBooking.runId, runId), eq(acuityImportBooking.acuityId, 'A-3')));
          await tx.execute(sql`update class_session set starts_at = starts_at + interval '7 minutes' where id = ${b.classId}`);
        },
      }),
    );
    expect(err.lista[0]).toBe('No cuadra:');
    expect(err.lista).toContain('Reserva A-3 (eva@ejemplo.mx): está en la clase del 2027-01-05T13:07:00.000Z, y en Acuity era la del 2027-01-05T13:00:00.000Z');
    expect(await huella()).toEqual(antes);
  });

  it('el cuadre suelto ve un aviso con la hora real de la base después de la corrida', async () => {
    const r = await aplicar(datosDeEscena(), await seco());
    expect(await cuadrar(db, r.runId)).toEqual([]);
    await notifyStudent(db, await idDe('nueva@ejemplo.mx'), notices.textosCambiaron('v2'), { horaReal: true });
    expect(await cuadrar(db, r.runId)).toContain('Alumna nueva@ejemplo.mx: recibió 1 aviso en la corrida');
  });

  it('un clases mal hecho al dar el paquete (+1) no cuadra, con la fórmula true', async () => {
    const plan = await seco();
    const antes = await huella();
    const err = await errorDe(aplicar(datosDeEscena(), plan, {}, { alterarClases: true }));
    expect(err.lista[0]).toBe('No cuadra:');
    expect(err.lista).toContain('Paquete P-1 (nueva@ejemplo.mx): saldo 6, debía 5');
    expect(await huella()).toEqual(antes);
  });

  it('la lista de espera con un lugar que se suelta (liberado): la de LÜMA en espera recibe su aviso como con bookTx (R25) y cuadra', async () => {
    await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: { ...DEFAULT_BOOKING_RULES, esperaSinTurnos: true } })
      .onConflictDoUpdate({ target: setting.key, set: { value: { ...DEFAULT_BOOKING_RULES, esperaSinTurnos: true } } });
    const [cl] = await db.select({ id: classSession.id }).from(classSession).where(eq(classSession.startsAt, at('2027-01-05', '08:00')));
    // Eva (importada) tenía apartado el reformer 3, pero su oferta ya venció: entra en otro y el 3 queda libre.
    const apartado = escena.studio.reformers[2].id;
    await db.insert(waitlistEntry).values({ classId: cl.id, studentId: escena.eva, status: 'ofrecida', reformerId: apartado, offeredAt: at('2026-12-29', '08:00'), offerExpiresAt: at('2026-12-29', '10:00') });
    const wanda = idDeAlumna();
    await db.insert(student).values({ id: wanda, name: 'Wanda', email: 'wanda@ejemplo.mx' });
    await grantPackage(db, SISTEMA, { studentId: wanda, typeKey: '12' }, ahora);
    await db.insert(waitlistEntry).values({ classId: cl.id, studentId: wanda, status: 'esperando' });

    const r = await aplicar(datosDeEscena(), await seco());
    expect(await cuadrar(db, r.runId)).toEqual([]);
    const [suya] = await db.select({ reformerId: booking.reformerId }).from(booking).where(eq(booking.studentId, escena.eva));
    expect(suya.reformerId).not.toBe(apartado);
    // Sin turnos, `retryOffers` no avisa: el aviso a Wanda sale de `offerFreePlaces`, como en `bookTx`.
    const avisos = await db.select({ kind: studentNotification.kind }).from(studentNotification).where(eq(studentNotification.studentId, wanda));
    expect(avisos).toEqual([{ kind: 'lugar_para_todas' }]);
    expect(await db.select().from(studentNotification).where(eq(studentNotification.studentId, escena.eva))).toEqual([]);
  });
});

describe('el cuadre suelto y el reloj de la app (revisión de la guía)', () => {
  it('punto 6: la meta que deja el reloj al cerrar la primera clase (closeFinishedClasses) no es falla; sale como dato', async () => {
    const r = await aplicar(datosDeEscena(), await seco());
    // La clase de A-1 termina: el reloj la cierra, la reserva de Nora cuenta como tomada y le llega la meta 1.
    expect(await closeFinishedClasses(db, at('2027-01-04', '10:00'))).toBeGreaterThan(0);
    const avisos = await db.select({ kind: studentNotification.kind }).from(studentNotification).where(eq(studentNotification.studentId, await idDe('nueva@ejemplo.mx')));
    expect(avisos.map((a) => a.kind)).toEqual(['meta']);

    const datos: string[] = [];
    expect(await cuadrar(db, r.runId, at('2027-01-04', '10:00'), { datos })).toEqual([]);
    expect(datos).toEqual([
      'Reserva A-1 (nueva@ejemplo.mx): su clase ya pasó y quedó tomada; no cuenta como uso de la app',
      'Alumna nueva@ejemplo.mx: recibió 1 aviso del reloj (recordatorio de clase, «Tu paquete vence», meta, oferta o lugar de la lista de espera); no cuenta como uso de la app',
    ]);
  });

  it('punto 3: una falta que marcó la coach y cerró el reloj sale como dato; con la hora del cuadre antes del fin de la clase, sí es falla', async () => {
    const r = await aplicar(datosDeEscena(), await seco());
    const [a1] = await db.select({ bookingId: acuityImportBooking.bookingId }).from(acuityImportBooking).where(and(eq(acuityImportBooking.runId, r.runId), eq(acuityImportBooking.acuityId, 'A-1')));
    const coach = await makeEquipo(db, 'duena');
    await markAttendance(db, { kind: 'equipo', id: coach.id }, { bookingId: a1.bookingId!, mark: 'falta' }, at('2027-01-04', '08:10'));
    expect(await closeFinishedClasses(db, at('2027-01-04', '10:00'))).toBeGreaterThan(0);

    const datos: string[] = [];
    expect(await cuadrar(db, r.runId, at('2027-01-04', '10:00'), { datos })).toEqual([]);
    expect(datos).toEqual(['Reserva A-1 (nueva@ejemplo.mx): su clase ya pasó y quedó como falta; no cuenta como uso de la app']);
    expect(await cuadrar(db, r.runId, at('2027-01-04', '08:30'))).toContain('Reserva A-1 (nueva@ejemplo.mx): está falta, debía estar reservada');
  });

  it('una importada que la alumna cancela sigue como falla aunque el reloj cierre después su clase', async () => {
    const r = await aplicar(datosDeEscena(), await seco());
    const [a1] = await db.select({ bookingId: acuityImportBooking.bookingId }).from(acuityImportBooking).where(and(eq(acuityImportBooking.runId, r.runId), eq(acuityImportBooking.acuityId, 'A-1')));
    const nora = await idDe('nueva@ejemplo.mx');
    await cancelBooking(db, alumna(nora), { studentId: nora, bookingId: a1.bookingId! }, at('2027-01-02', '10:00'));
    await closeFinishedClasses(db, at('2027-01-04', '10:00'));
    const [b] = await db.select({ status: booking.status, cerrada: classSession.closedAt }).from(booking).innerJoin(classSession, eq(classSession.id, booking.classId)).where(eq(booking.id, a1.bookingId!));
    expect(b.status).toBe('cancelada');
    expect(b.cerrada).not.toBeNull();

    const datos: string[] = [];
    expect(await cuadrar(db, r.runId, at('2027-01-04', '10:00'), { datos })).toContain('Reserva A-1 (nueva@ejemplo.mx): está cancelada, debía estar reservada');
    expect(datos.some((d) => d.startsWith('Reserva A-1'))).toBe(false);
  });

  it('una importada puesta a tomada a mano, en una clase que el reloj no cerró, es falla aunque su hora ya pasó', async () => {
    const r = await aplicar(datosDeEscena(), await seco());
    const [a1] = await db.select({ bookingId: acuityImportBooking.bookingId }).from(acuityImportBooking).where(and(eq(acuityImportBooking.runId, r.runId), eq(acuityImportBooking.acuityId, 'A-1')));
    await db.update(booking).set({ status: 'tomada' }).where(eq(booking.id, a1.bookingId!));
    const [b] = await db.select({ cerrada: classSession.closedAt }).from(booking).innerJoin(classSession, eq(classSession.id, booking.classId)).where(eq(booking.id, a1.bookingId!));
    expect(b.cerrada).toBeNull();

    const datos: string[] = [];
    expect(await cuadrar(db, r.runId, at('2027-01-04', '10:00'), { datos })).toContain('Reserva A-1 (nueva@ejemplo.mx): está tomada, debía estar reservada');
    expect(datos.some((d) => d.startsWith('Reserva A-1'))).toBe(false);
  });

  it('punto 6: los avisos de lugar de la lista de espera (lugar_liberado y lugar_para_todas) tampoco son falla', async () => {
    const r = await aplicar(datosDeEscena(), await seco());
    const c = { when: 'lun 4 ene · 8:00 AM', time: '8:00 AM', coach: 'Cami' };
    const entrada = randomUUID();
    await notifyStudent(db, escena.eva, notices.lugarLiberado(entrada, escena.claseLlenaId, c, at('2027-01-04', '07:00'), at('2027-01-04', '06:00')));
    await notifyStudent(db, escena.eva, notices.lugarParaTodas(entrada, escena.claseLlenaId, c, at('2027-01-04', '06:30')));
    const datos: string[] = [];
    expect(await cuadrar(db, r.runId, undefined, { datos })).toEqual([]);
    expect(datos).toEqual(['Alumna eva@ejemplo.mx: recibió 2 avisos del reloj (recordatorio de clase, «Tu paquete vence», meta, oferta o lugar de la lista de espera); no cuenta como uso de la app']);
  });

  it('dentro de la corrida, un aviso del reloj (recordatorio) también la deshace', async () => {
    const plan = await seco();
    const antes = await huella();
    const err = await errorDe(
      aplicar(datosDeEscena(), plan, {}, {
        antesDelCuadre: async (tx, runId) => {
          const [b] = await tx.select({ bookingId: acuityImportBooking.bookingId }).from(acuityImportBooking).where(and(eq(acuityImportBooking.runId, runId), eq(acuityImportBooking.acuityId, 'A-1')));
          const [nueva] = await tx.select({ id: acuityImportStudent.studentId }).from(acuityImportStudent).where(and(eq(acuityImportStudent.runId, runId), eq(acuityImportStudent.email, 'nueva@ejemplo.mx')));
          await notifyStudent(tx, nueva.id, notices.recordatorio(b.bookingId!, { when: 'lun 4 ene · 8:00 AM', time: '8:00 AM', coach: 'Cami' }, 1, '2027-01-04', '2027-01-04'));
        },
      }),
    );
    expect(err.lista).toContain('Alumna nueva@ejemplo.mx: recibió 1 aviso en la corrida');
    expect(await huella()).toEqual(antes);
  });

  it('xid8Desde: arma el xid8 del xmin con la época de yo, también cuando el contador dio la vuelta', async () => {
    const xid8 = async (xmin: number, yo: number) =>
      ((await db.execute(sql`select (${xid8Desde(sql`${String(xmin)}::bigint`, sql`${String(yo)}::bigint`)})::text as x`)).rows[0] as { x: string }).x;
    const E = 2 ** 32; // todo cabe en un número de JavaScript (menos de 2⁵³)
    expect(await xid8(E - 2, 5 * E + 3)).toBe(String(4 * E + E - 2));
    expect(await xid8(2, 5 * E + E - 1)).toBe(String(6 * E + 2));
    expect(await xid8(7, 5 * E + 3)).toBe(String(5 * E + 7));
  });

  it('punto 6: los avisos del reloj (recordatorio y «Tu paquete vence») no son falla; salen aparte, como dato', async () => {
    const r = await aplicar(datosDeEscena(), await seco());
    // El reloj de verdad: el recordatorio de A-1 una hora antes, y «Tu paquete vence» dos días antes de P-1.
    expect(await sendReminders(db, new Date(at('2027-01-04', '08:00').getTime() - 60 * 60_000))).toBeGreaterThan(0);
    const [p1] = await db
      .select({ expiresOn: studentPackage.expiresOn })
      .from(acuityImportPackage)
      .innerJoin(studentPackage, eq(studentPackage.id, acuityImportPackage.packageId))
      .where(and(eq(acuityImportPackage.runId, r.runId), eq(acuityImportPackage.code, 'P-1')));
    expect(await sendExpiryNotices(db, at(addDays(p1.expiresOn, -2), '12:00'))).toBeGreaterThan(0);

    const datos: string[] = [];
    expect(await cuadrar(db, r.runId, undefined, { datos })).toEqual([]);
    expect(datos).toContain('Alumna nueva@ejemplo.mx: recibió 2 avisos del reloj (recordatorio de clase, «Tu paquete vence», meta, oferta o lugar de la lista de espera); no cuenta como uso de la app');
  });

  it('punto 6: el aviso de oferta de lugar vencida (expireOffers) tampoco es falla; sale como dato', async () => {
    const r = await aplicar(datosDeEscena(), await seco());
    // A Eva (importada) se le ofreció un lugar en la clase de A-1 y no lo tomó: el reloj vence la oferta y le avisa.
    const [ref] = await db.select({ id: reformer.id }).from(reformer).where(eq(reformer.inUse, true)).limit(1);
    const inicio = at('2027-01-04', '08:00');
    await db.insert(waitlistEntry).values({
      classId: escena.claseLlenaId, studentId: escena.eva, status: 'ofrecida', reformerId: ref.id,
      offeredAt: new Date(inicio.getTime() - 5 * 60 * 60_000), offerExpiresAt: new Date(inicio.getTime() - 4 * 60 * 60_000),
    });
    expect(await expireOffers(db, new Date(inicio.getTime() - 3 * 60 * 60_000))).toBe(1);
    const [aviso] = await db.select({ kind: studentNotification.kind }).from(studentNotification).where(eq(studentNotification.studentId, escena.eva));
    expect(aviso.kind).toBe('tiempo_acabado');

    const datos: string[] = [];
    expect(await cuadrar(db, r.runId, undefined, { datos })).toEqual([]);
    expect(datos).toEqual(['Alumna eva@ejemplo.mx: recibió 1 aviso del reloj (recordatorio de clase, «Tu paquete vence», meta, oferta o lugar de la lista de espera); no cuenta como uso de la app']);
  });

  it('punto 6: un aviso que no es del reloj sí es falla, aunque haya otros del reloj', async () => {
    const r = await aplicar(datosDeEscena(), await seco());
    await sendReminders(db, new Date(at('2027-01-04', '08:00').getTime() - 60 * 60_000));
    await notifyStudent(db, await idDe('nueva@ejemplo.mx'), notices.textosCambiaron('v2'));
    expect(await cuadrar(db, r.runId)).toEqual(['Alumna nueva@ejemplo.mx: recibió 1 aviso en la corrida']);
  });

  it('punto 8: un movimiento de clases de una importada después de la corrida es falla; los de la corrida, no', async () => {
    const r = await aplicar(datosDeEscena(), await seco());
    expect(await cuadrar(db, r.runId)).toEqual([]);
    const nueva = await idDe('nueva@ejemplo.mx');
    const [p1] = await db.select({ id: acuityImportPackage.packageId }).from(acuityImportPackage).where(and(eq(acuityImportPackage.runId, r.runId), eq(acuityImportPackage.code, 'P-1')));
    await db.insert(creditMovement).values({ packageId: p1.id, studentId: nueva, delta: 1, reason: 'ajuste', actorKind: 'sistema', note: 'prueba' });
    expect(await cuadrar(db, r.runId)).toContain('Alumna nueva@ejemplo.mx: tiene 1 movimiento de clases después de la corrida');
  });
});

describe('aplicar con la otra fórmula de [ABIERTO-4] (descuentaAlReservar = false)', () => {
  beforeEach(() => {
    descuenta = false;
  });

  it('1 con false: clases = R (menos las que pasaron), saldo = clases − las que entran, y cuadra', async () => {
    const plan = await seco();
    expect(plan.pendientes).toEqual([]);
    const r = await aplicar(datosDeEscena(), plan, { descuentaAlReservar: false });
    expect(r).toMatchObject({ creadas: 3, existentes: 1, paquetes: 4, entraron: 4, noEntraron: 1 });
    expect(await cuadrar(db, r.runId)).toEqual([]);
    const [run] = await db.select({ conteos: acuityImportRun.conteos }).from(acuityImportRun).where(eq(acuityImportRun.id, r.runId));
    expect(run.conteos.descuenta_al_reservar).toBe(0);
    expect((await loadPackages(db, await idDe('nueva@ejemplo.mx')))[0]).toMatchObject({ classes: 5, balance: 3 });
    expect((await loadPackages(db, await idDe('sinclase@ejemplo.mx')))[0]).toMatchObject({ classes: 3, balance: 3 });
    expect((await loadPackages(db, await idDe('suelta@ejemplo.mx')))[0]).toMatchObject({ classes: 1, balance: 0 });
    expect((await loadPackages(db, escena.eva))[0]).toMatchObject({ classes: null, balance: 0 });
    const esperados = await db.select({ code: acuityImportPackage.code, expectedBalance: acuityImportPackage.expectedBalance }).from(acuityImportPackage).orderBy(asc(acuityImportPackage.code));
    expect(esperados).toEqual([
      { code: 'P-1', expectedBalance: 3 },
      { code: 'P-2', expectedBalance: 0 },
      { code: 'P-3', expectedBalance: 3 },
      { code: 'suelta:A-5', expectedBalance: 0 },
    ]);
    for (const email of ['nueva@ejemplo.mx', 'eva@ejemplo.mx', 'sinclase@ejemplo.mx', 'suelta@ejemplo.mx']) {
      expect(await invariantesReservas(db, await idDe(email), ahora)).toEqual([]);
    }
  });

  it('con false, un clases mal hecho (+1) que el saldo esperado sigue igual no cuadra: el cuadre no copia el cálculo', async () => {
    const plan = await seco();
    const antes = await huella();
    const err = await errorDe(aplicar(datosDeEscena(), plan, { descuentaAlReservar: false }, { alterarClases: true }));
    expect(err.lista[0]).toBe('No cuadra:');
    // El saldo (6 − 2 = 4) es el esperado que anotó la corrida: solo el cuadre de lo anotado lo ve.
    expect(err.lista.some((f) => /^Paquete P-1 \(nueva@ejemplo\.mx\): saldo /.test(f))).toBe(false);
    expect(err.lista).toContain('Paquete P-1 (nueva@ejemplo.mx): tiene 6 clases, y de lo anotado salen 5');
    expect(await huella()).toEqual(antes);
  });

  it('con false, un código vencido antes del corte se trae con clases = N y cuadra', async () => {
    const datos = datosDeEscena();
    datos.paquetes.push({ codigo: 'P-8', correo: 'nueva@ejemplo.mx', nombreDeQuien: 'Nora Nueva', producto: '8 clases', restantes: 4, venceEl: '2026-12-20', compradoEl: '2026-11-15', tipos: ['Reformer grupal'], fila: 8 });
    datos.reservas.push({ ...datos.reservas[0], idAcuity: 'A-8', fecha: '2027-01-06', hora: '18:00', codigo: 'P-8', reservadaEl: '2026-12-18T10:00:00-05:00' });
    const plan = await seco(datos);
    expect(plan.paquetes.find((x) => x.codigo === 'P-8')).toMatchObject({ restantes: 0, reservasDesdeCorte: 1, clases: 1 });
    const r = await aplicar(datos, plan, { descuentaAlReservar: false });
    expect(await cuadrar(db, r.runId)).toEqual([]);
    const [p8] = await db.select({ expectedBalance: acuityImportPackage.expectedBalance }).from(acuityImportPackage).where(eq(acuityImportPackage.code, 'P-8'));
    expect(p8.expectedBalance).toBe(0);
  });
});
