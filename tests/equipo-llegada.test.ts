import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { auditLog, booking, classSession, freezeRequest, packageSale, student, studentNotification, studentPackage } from '@/db/schema';
import { grantPackage } from '@/lib/booking/packages';
import { NO_ENCONTRADA, SIN_PERMISO } from '@/lib/equipo/acceso';
import { datosSchema } from '@/lib/equipo/alumna-datos';
import * as llegada from '@/lib/equipo/llegada';
import { VENTA_REPETIDA, venderPaquete } from '@/lib/equipo/ventas';
import { createTestDb } from './helpers/db';
import { SISTEMA, at, fillClass, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';
import { vioDe } from './helpers/vio';

/** Al equipo no se le habla como a la alumna: ningún texto que le llegue dice «tu», «tus», «tienes» ni «te». */
const A_LA_ALUMNA = /\b(tu|tus|tienes|te)\b/i;
// Red general, como en `equipo-reservas.test.ts`: todo mensaje que sale de `recibirAlumna` se revisa, menos «No tienes permiso…».
const mensajes: string[] = [];
const recibirAlumna = async (...a: Parameters<typeof llegada.recibirAlumna>) => {
  try {
    return await llegada.recibirAlumna(...a);
  } catch (err) {
    if (err instanceof Error && err.message !== SIN_PERMISO) mensajes.push(err.message);
    throw err;
  }
};
let revisados = 0;
afterEach(() => {
  for (const m of mensajes.splice(0)) {
    revisados++;
    expect(m).not.toMatch(A_LA_ALUMNA);
  }
});
afterAll(() => {
  expect(revisados).toBeGreaterThan(5); // la red sí atrapó mensajes
});

let db: Db;
let studio: Studio;
let cls: string;
const HOY = '2026-11-25';
const YA_EMPEZO = at(HOY, '08:10');
/** 12 clases en efectivo, con un `ventaId` nuevo cada vez. */
const doce = async () => ({ ventaId: randomUUID(), typeKey: '12', vio: await vioDe(db, '12'), pago: { cortesia: false as const, precioVisto: 210000, pagos: [{ method: 'efectivo' as const, amountCents: 210000 }] } });
const LUCIA = datosSchema.parse({ name: 'Lucía', lastName: 'Gómez', phone: '9981115530', email: 'lucia@correo.mx' });
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  cls = await makeClass(db, studio, HOY, '08:00');
});

describe('llegó sin reserva', () => {
  it('nueva: alta, paquete y lugar en una sola vez, con la clase ya empezada, y sin avisos a la alumna', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const r = await recibirAlumna(db, recepcion, { classId: cls, alumna: { nueva: LUCIA }, paquete: await doce(), llegada: true }, YA_EMPEZO);
    const [b] = await db.select().from(booking).where(eq(booking.id, r.bookingId));
    expect(b).toMatchObject({ studentId: r.studentId, status: 'reservada', attendance: null });
    expect(await db.select().from(packageSale)).toHaveLength(1);
    expect((await db.select().from(auditLog)).map((a) => a.action).sort()).toEqual(['alumna.alta', 'alumna.vender', 'reserva.reservar']);
    // Pregunta 7: ni «reserva hecha» ni «pocas clases».
    expect(await db.select().from(studentNotification).where(eq(studentNotification.studentId, r.studentId))).toEqual([]);
  });
  it('el doble envío (mismo `ventaId`) devuelve la primera llegada: una alumna, una venta, un paquete y un lugar', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const input = { classId: cls, alumna: { nueva: LUCIA }, paquete: await doce(), llegada: true };
    const [x, y] = await Promise.all([recibirAlumna(db, recepcion, input, YA_EMPEZO), recibirAlumna(db, recepcion, input, YA_EMPEZO)]);
    expect(y).toMatchObject({ studentId: x.studentId, bookingId: x.bookingId, packageId: x.packageId });
    expect(await db.select().from(student).where(eq(student.email, 'lucia@correo.mx'))).toHaveLength(1);
    expect(await db.select().from(packageSale)).toHaveLength(1);
    expect(await db.select().from(studentPackage)).toHaveLength(1);
    expect(await db.select().from(booking).where(eq(booking.studentId, x.studentId))).toHaveLength(1);
  });
  it('ya es alumna y le quedan clases: solo el lugar; si ya tiene lugar, se lo dice al equipo en tercera persona', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const ana = await makeStudent(db, 'Ana');
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, at('2026-11-23', '10:00'));
    const r = await recibirAlumna(db, recepcion, { classId: cls, alumna: { studentId: ana }, llegada: true }, YA_EMPEZO);
    expect(r.studentId).toBe(ana);
    expect(r.packageId).toBeDefined();
    await expect(recibirAlumna(db, recepcion, { classId: cls, alumna: { studentId: ana }, llegada: true }, YA_EMPEZO)).rejects.toThrow('Ya tiene lugar en esta clase.');
  });
  it('si el lugar ya no está, no se guarda nada: ni la alumna ni la venta', async () => {
    await fillClass(db, cls, at('2026-11-23', '10:00'));
    const recepcion = await makeEquipo(db, 'recepcion');
    await expect(recibirAlumna(db, recepcion, { classId: cls, alumna: { nueva: LUCIA }, paquete: await doce(), llegada: true }, YA_EMPEZO)).rejects.toThrow();
    expect(await db.select().from(student).where(eq(student.email, 'lucia@correo.mx'))).toEqual([]);
    expect(await db.select().from(packageSale)).toEqual([]);
  });
  it('sin paquete y sin clases: «No le quedan clases para este día.»; ya terminó o el reloj ya la cerró: «Esta clase ya terminó.»', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const ana = await makeStudent(db, 'Ana');
    await expect(recibirAlumna(db, recepcion, { classId: cls, alumna: { studentId: ana }, llegada: true }, YA_EMPEZO)).rejects.toThrow('No le quedan clases para este día.');
    await expect(recibirAlumna(db, recepcion, { classId: cls, alumna: { studentId: ana }, paquete: await doce(), llegada: true }, at(HOY, '09:00'))).rejects.toThrow('Esta clase ya terminó.');
    // C1: el reloj la cerró entre el `now` de la acción y la transacción.
    await db.update(classSession).set({ closedAt: at(HOY, '08:05') }).where(eq(classSession.id, cls));
    await expect(recibirAlumna(db, recepcion, { classId: cls, alumna: { studentId: ana }, paquete: await doce(), llegada: true }, YA_EMPEZO)).rejects.toThrow('Esta clase ya terminó.');
    expect(await db.select().from(packageSale)).toEqual([]);
  });
  it('caso 2 del dinero (2026-12-12): con un paquete que ese día no le sirve (Ilimitado ya usado, en pausa, por empezar), no se vende: antes cobraba y la reserva fallaba', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const DIO = at('2026-11-23', '10:00');
    const ANTES = at(HOY, '06:00');
    // Ilimitado ya usado ese día (otra clase a las 7).
    const paola = await makeStudent(db, 'Paola');
    await grantPackage(db, SISTEMA, { studentId: paola, typeKey: 'ilimitado' }, DIO);
    await llegada.recibirAlumna(db, recepcion, { classId: await makeClass(db, studio, HOY, '07:00'), alumna: { studentId: paola }, llegada: false }, DIO);
    // En pausa ese día.
    const renata = await makeStudent(db, 'Renata');
    const deRenata = await grantPackage(db, SISTEMA, { studentId: renata, typeKey: '12' }, DIO);
    await db.insert(freezeRequest).values({ studentId: renata, packageId: deRenata, fromDate: HOY, toDate: HOY, reason: 'viaje', status: 'aceptada' });
    // Uno que empieza después.
    const paula = await makeStudent(db, 'Paula');
    await grantPackage(db, SISTEMA, { studentId: paula, typeKey: '12', startsOn: '2026-11-28' }, DIO);
    const paquetes = (await db.select().from(studentPackage)).length;
    for (const id of [paola, renata, paula]) {
      await expect(recibirAlumna(db, recepcion, { classId: cls, alumna: { studentId: id }, paquete: await doce(), llegada: false }, ANTES)).rejects.toThrow('No le quedan clases para este día.');
    }
    expect(await db.select().from(packageSale)).toEqual([]);
    expect(await db.select().from(studentPackage)).toHaveLength(paquetes);
    // Con el paquete vencido sí le sirve: el nuevo empieza hoy.
    const rita = await makeStudent(db, 'Rita');
    const deRita = await grantPackage(db, SISTEMA, { studentId: rita, typeKey: '3' }, DIO);
    await db.update(studentPackage).set({ startsOn: '2026-10-01', expiresOn: '2026-11-01' }).where(eq(studentPackage.id, deRita));
    expect(await recibirAlumna(db, recepcion, { classId: cls, alumna: { studentId: rita }, paquete: await doce(), llegada: false }, ANTES)).toMatchObject({ studentId: rita });
    expect(await db.select().from(packageSale)).toHaveLength(1);
  });
  it('llegada solo en una clase de hoy; sin llegada, la ventana de siempre (y con sus avisos)', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const ana = await makeStudent(db, 'Ana');
    const manana = await makeClass(db, studio, '2026-11-26', '08:00');
    await expect(recibirAlumna(db, recepcion, { classId: manana, alumna: { studentId: ana }, paquete: await doce(), llegada: true }, YA_EMPEZO)).rejects.toThrow('Esa clase no es de hoy.');
    await expect(recibirAlumna(db, recepcion, { classId: cls, alumna: { studentId: ana }, paquete: await doce(), llegada: false }, YA_EMPEZO)).rejects.toThrow('Esta clase ya empezó.');
    const r = await recibirAlumna(db, recepcion, { classId: manana, alumna: { studentId: ana }, paquete: await doce(), llegada: false }, YA_EMPEZO);
    expect(r.bookingId).toBeDefined();
    expect((await db.select().from(studentNotification).where(eq(studentNotification.studentId, ana))).length).toBeGreaterThan(0);
  });
  it('permisos: la coach no; sin «Dar de alta» no hay nueva; una clase que no ve no existe', async () => {
    const coach = await makeEquipo(db, 'coach');
    await expect(recibirAlumna(db, coach, { classId: cls, alumna: { nueva: LUCIA }, paquete: await doce(), llegada: true }, YA_EMPEZO)).rejects.toThrow(SIN_PERMISO);
    const soloReservar = await makeEquipo(db, 'recepcion', { permissions: ['clases.ver_todas', 'reservas.alumnas', 'paquetes.vender'] });
    await expect(recibirAlumna(db, soloReservar, { classId: cls, alumna: { nueva: LUCIA }, paquete: await doce(), llegada: true }, YA_EMPEZO)).rejects.toThrow(SIN_PERMISO);
    const sinVer = await makeEquipo(db, 'recepcion', { permissions: ['reservas.alumnas', 'alumnas.alta', 'paquetes.vender'] });
    await expect(recibirAlumna(db, sinVer, { classId: cls, alumna: { nueva: LUCIA }, paquete: await doce(), llegada: true }, YA_EMPEZO)).rejects.toThrow(NO_ENCONTRADA);
  });
  it('cortesía sin «Dar un paquete de cortesía»: no, y no se guarda nada', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const cortesia = { ventaId: randomUUID(), typeKey: '12', vio: await vioDe(db, '12'), pago: { cortesia: true as const } };
    await expect(recibirAlumna(db, recepcion, { classId: cls, alumna: { nueva: LUCIA }, paquete: cortesia, llegada: true }, YA_EMPEZO)).rejects.toThrow(SIN_PERMISO);
    expect(await db.select().from(student).where(eq(student.email, 'lucia@correo.mx'))).toEqual([]);
    expect(await db.select().from(packageSale)).toEqual([]);
  });
  it('el mismo `ventaId` con otra clase u otro paquete: «No pudimos guardar esta venta…», sin datos de la primera ni nada nuevo', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const tarde = await makeClass(db, studio, HOY, '18:00');
    const p = await doce();
    const x = await recibirAlumna(db, recepcion, { classId: cls, alumna: { nueva: LUCIA }, paquete: p, llegada: true }, YA_EMPEZO);
    await expect(recibirAlumna(db, recepcion, { classId: tarde, alumna: { nueva: LUCIA }, paquete: p, llegada: true }, YA_EMPEZO)).rejects.toThrow(VENTA_REPETIDA);
    const tres = { ventaId: p.ventaId, typeKey: '3', vio: await vioDe(db, '3'), pago: { cortesia: false as const, precioVisto: 60000, pagos: [{ method: 'efectivo' as const, amountCents: 60000 }] } };
    await expect(recibirAlumna(db, recepcion, { classId: cls, alumna: { nueva: LUCIA }, paquete: tres, llegada: true }, YA_EMPEZO)).rejects.toThrow(VENTA_REPETIDA);
    // Caso 15 del dinero: la misma llegada con otra forma de pago dice con cuál quedó y en qué lugar, sin otra venta.
    const conTarjeta = { ...p, pago: { cortesia: false as const, precioVisto: 210000, pagos: [{ method: 'tarjeta' as const, amountCents: 210000 }] } };
    await expect(recibirAlumna(db, recepcion, { classId: cls, alumna: { nueva: LUCIA }, paquete: conTarjeta, llegada: true }, YA_EMPEZO)).rejects.toMatchObject({
      message: VENTA_REPETIDA,
      actual: { cortesia: false, totalCents: 210000, pagos: [{ method: 'efectivo', amountCents: 210000 }], lugar: x.reformerNumber },
    });
    // Ya es alumna: la misma venta en otra clase tampoco se devuelve.
    await expect(recibirAlumna(db, recepcion, { classId: tarde, alumna: { studentId: x.studentId }, paquete: p, llegada: false }, YA_EMPEZO)).rejects.toThrow(VENTA_REPETIDA);
    expect(await db.select().from(packageSale)).toHaveLength(1);
    expect(await db.select().from(studentPackage)).toHaveLength(1);
    expect(await db.select({ classId: booking.classId }).from(booking).where(eq(booking.studentId, x.studentId))).toEqual([{ classId: cls }]);
  });
  it('repetir la llegada sin permiso no devuelve la primera: sin ver la clase, «No encontramos esa clase.»; sin los permisos, «No tienes permiso…»', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const input = { classId: cls, alumna: { nueva: LUCIA }, paquete: await doce(), llegada: true };
    await recibirAlumna(db, recepcion, input, YA_EMPEZO);
    const sinVer = await makeEquipo(db, 'recepcion', { permissions: ['reservas.alumnas', 'alumnas.alta', 'paquetes.vender'] });
    await expect(recibirAlumna(db, sinVer, input, YA_EMPEZO)).rejects.toThrow(NO_ENCONTRADA);
    const sinAlta = await makeEquipo(db, 'recepcion', { permissions: ['clases.ver_todas', 'reservas.alumnas', 'paquetes.vender'] });
    await expect(recibirAlumna(db, sinAlta, input, YA_EMPEZO)).rejects.toThrow(SIN_PERMISO);
    const sinVender = await makeEquipo(db, 'recepcion', { permissions: ['clases.ver_todas', 'reservas.alumnas', 'alumnas.alta'] });
    await expect(recibirAlumna(db, sinVender, input, YA_EMPEZO)).rejects.toThrow(SIN_PERMISO);
    await expect(recibirAlumna(db, await makeEquipo(db, 'coach'), input, YA_EMPEZO)).rejects.toThrow(SIN_PERMISO);
    expect(await db.select().from(packageSale)).toHaveLength(1);
    expect(await db.select().from(booking)).toHaveLength(1);
  });
});

describe('la clase se llenó al vender y reservar: «Venderle solo el paquete» (dibujo de lo apartado parte 2)', () => {
  const MANANA = '2026-11-26';
  it('recibir no deja nada; vender solo el paquete con el mismo `ventaId` vende una vez, sin reservar; el doble envío da la misma', async () => {
    const llenaCls = await makeClass(db, studio, MANANA, '08:00');
    await fillClass(db, llenaCls, YA_EMPEZO);
    const recepcion = await makeEquipo(db, 'recepcion');
    const ana = await makeStudent(db, 'Ana');
    const paquete = await doce();
    await expect(recibirAlumna(db, recepcion, { classId: llenaCls, alumna: { studentId: ana }, paquete, llegada: false }, YA_EMPEZO)).rejects.toThrow();
    expect(await db.select().from(packageSale)).toEqual([]);
    expect(await db.select().from(studentPackage).where(eq(studentPackage.studentId, ana))).toEqual([]);
    // Lo que manda la hoja: la venta de la ficha, con el mismo `ventaId`, el paquete y el pago (sin clase ni lugar).
    const v = await venderPaquete(db, recepcion, { studentId: ana, ...paquete }, YA_EMPEZO);
    const otra = await venderPaquete(db, recepcion, { studentId: ana, ...paquete }, YA_EMPEZO); // doble toque o reintento
    expect(otra).toEqual(v);
    expect(await db.select().from(packageSale)).toMatchObject([{ id: paquete.ventaId, studentId: ana, totalCents: 210000 }]);
    expect(await db.select().from(studentPackage).where(eq(studentPackage.studentId, ana))).toHaveLength(1);
    expect(await db.select().from(booking).where(eq(booking.studentId, ana))).toEqual([]);
  });
  it('sin permiso de vender no vende (ni con el mismo envío); la cortesía pide el suyo', async () => {
    const ana = await makeStudent(db, 'Ana');
    const soloReservar = await makeEquipo(db, 'recepcion', { permissions: ['clases.ver_todas', 'reservas.alumnas'] });
    await expect(venderPaquete(db, soloReservar, { studentId: ana, ...(await doce()) }, YA_EMPEZO)).rejects.toThrow(SIN_PERMISO);
    const recepcion = await makeEquipo(db, 'recepcion');
    await expect(venderPaquete(db, recepcion, { studentId: ana, ventaId: randomUUID(), typeKey: '12', vio: await vioDe(db, '12'), pago: { cortesia: true as const } }, YA_EMPEZO)).rejects.toThrow(SIN_PERMISO);
    expect(await db.select().from(packageSale)).toEqual([]);
  });
});
