import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { booking, classSession, creditMovement, reformer, setting, studentNotification, studentPackage, waitlistEntry } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { loadCambio } from '@/lib/alumna/cambiar-clase';
import { cancelBooking } from '@/lib/booking/cancel';
import { BOOKING_RULES_KEY, DEFAULT_BOOKING_RULES } from '@/lib/booking/rules';
import { ClassFullError, PlaceTakenError, balanceOf } from '@/lib/booking/core';
import { YA_LLEGASTE_CAMBIAR, moveBooking } from '@/lib/booking/move';
import { markAttendance } from '@/lib/booking/attendance';
import { moveClass } from '@/lib/booking/class-move';
import { requestFreeze, resolveFreeze } from '@/lib/booking/freeze';
import { grantPackage } from '@/lib/booking/packages';
import { joinWaitlist } from '@/lib/booking/waitlist';
import { createTestDb, makeMember } from './helpers/db';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';

let db: Db;
let studio: Studio;
let sofia: string;
let pkg: string;
let from: string;
let to: string;
let reserva: string;
const NOW = at('2026-11-23', '10:00');
const statusOf = async (id: string) => (await db.select({ s: booking.status }).from(booking).where(eq(booking.id, id)))[0].s;

beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  sofia = await makeStudent(db);
  pkg = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
  from = await makeClass(db, studio, '2026-11-25', '18:00');
  to = await makeClass(db, studio, '2026-11-26', '07:00');
  reserva = (await book(db, alumna(sofia), { studentId: sofia, classId: from }, NOW)).bookingId;
});

describe('cambiar de clase', () => {
  it('suelta una y toma la otra en un paso, sin usar otra clase', async () => {
    const r = await moveBooking(db, alumna(sofia), { studentId: sofia, bookingId: reserva, toClassId: to }, NOW);
    expect(await statusOf(reserva)).toBe('cancelada');
    expect(await statusOf(r.bookingId)).toBe('reservada');
    expect(r.packageId).toBe(pkg);
    expect(r.paquete).toBe('mismo');
    expect(await balanceOf(db, pkg)).toBe(11);
    const moves = (await db.select().from(creditMovement)).filter((m) => m.reason === 'cambio');
    expect(moves.map((m) => m.delta).sort()).toEqual([-1, 1]);
    const [n] = (await db.select().from(studentNotification)).filter((x) => x.kind === 'reserva_cambiada');
    expect(n.body).toBe('Jue 26 nov · 7:00 AM con Gaby · Reformer 3');
  });

  it('una alumna no cambia la reserva de otra', async () => {
    const mariana = await makeStudent(db, 'Mariana');
    await expect(moveBooking(db, alumna(mariana), { studentId: sofia, bookingId: reserva, toClassId: to }, NOW)).rejects.toThrow('No encontramos esa reserva.');
    await expect(moveBooking(db, alumna(mariana), { studentId: mariana, bookingId: reserva, toClassId: to }, NOW)).rejects.toThrow('No encontramos esa reserva.');
    expect(await statusOf(reserva)).toBe('reservada');
    expect(await balanceOf(db, pkg)).toBe(11);
  });

  it('dentro de las 6 horas ya no se puede', async () => {
    await expect(moveBooking(db, alumna(sofia), { studentId: sofia, bookingId: reserva, toClassId: to }, at('2026-11-25', '12:01'))).rejects.toThrow(
      'Faltan menos de 6 horas para tu clase, así que ya no se puede cambiar.',
    );
    expect(await statusOf(reserva)).toBe('reservada');
  });

  it('justo a las 6 horas todavía se puede', async () => {
    const r = await moveBooking(db, alumna(sofia), { studentId: sofia, bookingId: reserva, toClassId: to }, at('2026-11-25', '12:00'));
    expect(await statusOf(reserva)).toBe('cancelada');
    expect(await statusOf(r.bookingId)).toBe('reservada');
    expect(await balanceOf(db, pkg)).toBe(11);
  });

  it('marcada como que llegó: no se cambia, salvo que el estudio haya movido esa clase después de que reservó (decisión del 2026-12-08)', async () => {
    const equipo = { kind: 'equipo', id: (await makeMember(db, { role: 'coach', permissions: [] })).id } as const;
    // Sin mover la clase no se cambia: «ya llegaste», con su texto de cambiar.
    await markAttendance(db, equipo, { bookingId: reserva, mark: 'llego' }, at('2026-11-25', '17:40'));
    await expect(moveBooking(db, alumna(sofia), { studentId: sofia, bookingId: reserva, toClassId: to }, at('2026-11-25', '17:45'))).rejects.toThrow(YA_LLEGASTE_CAMBIAR);
    expect(await statusOf(reserva)).toBe('reservada');
    // El estudio la mueve (eso borra la lista); se vuelve a marcar a la hora nueva y sí se puede cambiar, sin costo.
    await moveClass(db, SISTEMA, { classId: from, time: '19:00' }, at('2026-11-25', '17:50'));
    await markAttendance(db, equipo, { bookingId: reserva, mark: 'llego' }, at('2026-11-25', '18:40'));
    expect((await db.select({ a: booking.attendance }).from(booking).where(eq(booking.id, reserva)))[0].a).toBe('llego');
    const r = await moveBooking(db, alumna(sofia), { studentId: sofia, bookingId: reserva, toClassId: to }, at('2026-11-25', '18:45'));
    expect(await statusOf(reserva)).toBe('cancelada');
    expect(await statusOf(r.bookingId)).toBe('reservada');
    expect(await balanceOf(db, pkg)).toBe(11);
  });

  it('marcada como que llegó, aunque todavía sea a tiempo (cancelar sin costo hasta que empiece): sin mover la clase no se cambia; movida, sí', async () => {
    await db
      .insert(setting)
      .values({ key: BOOKING_RULES_KEY, value: { ...DEFAULT_BOOKING_RULES, cancelarHoras: 0 } })
      .onConflictDoUpdate({ target: setting.key, set: { value: { ...DEFAULT_BOOKING_RULES, cancelarHoras: 0 } } });
    const equipo = { kind: 'equipo', id: (await makeMember(db, { role: 'coach', permissions: [] })).id } as const;
    await markAttendance(db, equipo, { bookingId: reserva, mark: 'llego' }, at('2026-11-25', '17:40'));
    await expect(moveBooking(db, alumna(sofia), { studentId: sofia, bookingId: reserva, toClassId: to }, at('2026-11-25', '17:45'))).rejects.toThrow(YA_LLEGASTE_CAMBIAR);
    expect(await statusOf(reserva)).toBe('reservada');
    // Desmarcada, a tiempo, sí se cambiaría; pero marcada y con la clase movida por el estudio también se puede.
    await moveClass(db, SISTEMA, { classId: from, time: '19:00' }, at('2026-11-25', '17:50'));
    await markAttendance(db, equipo, { bookingId: reserva, mark: 'llego' }, at('2026-11-25', '18:40'));
    const r = await moveBooking(db, alumna(sofia), { studentId: sofia, bookingId: reserva, toClassId: to }, at('2026-11-25', '18:45'));
    expect(await statusOf(reserva)).toBe('cancelada');
    expect(await statusOf(r.bookingId)).toBe('reservada');
    expect(await balanceOf(db, pkg)).toBe(11);
  });

  it('con la clase que tenía ya empezada no se puede', async () => {
    await expect(moveBooking(db, alumna(sofia), { studentId: sofia, bookingId: reserva, toClassId: to }, at('2026-11-25', '18:30'))).rejects.toThrow('Esta clase ya empezó.');
    expect(await statusOf(reserva)).toBe('reservada');
  });

  it('con la última clase de su paquete también se puede, y el saldo sigue en 0', async () => {
    const ana = await makeStudent(db, 'Ana');
    const muestra = await grantPackage(db, SISTEMA, { studentId: ana, typeKey: 'muestra' }, NOW);
    const b = await book(db, alumna(ana), { studentId: ana, classId: from }, NOW);
    expect(await balanceOf(db, muestra)).toBe(0);
    const r = await moveBooking(db, alumna(ana), { studentId: ana, bookingId: b.bookingId, toClassId: to }, NOW);
    expect(r.packageId).toBe(muestra);
    expect(r.paquete).toBe('mismo');
    expect(await statusOf(r.bookingId)).toBe('reservada');
    expect(await balanceOf(db, muestra)).toBe(0);
  });

  it('a una clase que todavía no abre o que el estudio canceló, no; se queda con la que tenía', async () => {
    const lejos = await makeClass(db, studio, '2026-12-20', '07:00');
    await expect(moveBooking(db, alumna(sofia), { studentId: sofia, bookingId: reserva, toClassId: lejos }, NOW)).rejects.toThrow('Esta clase se abre 7 días antes.');
    const cancelada = await makeClass(db, studio, '2026-11-27', '07:00');
    await db.update(classSession).set({ status: 'cancelada' }).where(eq(classSession.id, cancelada));
    await expect(moveBooking(db, alumna(sofia), { studentId: sofia, bookingId: reserva, toClassId: cancelada }, NOW)).rejects.toThrow('El estudio canceló esta clase.');
    expect(await statusOf(reserva)).toBe('reservada');
    expect(await balanceOf(db, pkg)).toBe(11);
  });

  it('si la clase nueva está llena, se queda con la que tenía', async () => {
    await fillClass(db, to, NOW);
    await expect(moveBooking(db, alumna(sofia), { studentId: sofia, bookingId: reserva, toClassId: to }, NOW)).rejects.toBeInstanceOf(ClassFullError);
    expect(await statusOf(reserva)).toBe('reservada');
    expect(await balanceOf(db, pkg)).toBe(11);
  });

  it('si le ganan el reformer en la clase nueva, se queda con la que tenía', async () => {
    const mariana = await makeStudent(db, 'Mariana');
    await grantPackage(db, SISTEMA, { studentId: mariana, typeKey: '12' }, NOW);
    const m = await book(db, alumna(mariana), { studentId: mariana, classId: to }, NOW);
    await expect(moveBooking(db, alumna(sofia), { studentId: sofia, bookingId: reserva, toClassId: to, reformerId: m.reformerId }, NOW)).rejects.toBeInstanceOf(PlaceTakenError);
    expect(await statusOf(reserva)).toBe('reservada');
  });

  it('la clase nueva tiene que caber en alguno de sus paquetes', async () => {
    // Un paquete que vence el 26 de noviembre: la clase del 27 queda fuera.
    const ana = await makeStudent(db, 'Ana');
    const anaPkg = await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12', startsOn: '2026-10-27' }, NOW);
    const b = await book(db, alumna(ana), { studentId: ana, classId: from }, NOW);
    const fuera = await makeClass(db, studio, '2026-11-27', '07:00');
    await expect(moveBooking(db, alumna(ana), { studentId: ana, bookingId: b.bookingId, toClassId: fuera }, NOW)).rejects.toThrow('Esa clase queda fuera de tu paquete: vence antes de ese día.');
    expect(await statusOf(b.bookingId)).toBe('reservada');
    expect(await balanceOf(db, anaPkg)).toBe(11);
  });

  it('con el Ilimitado: a otra hora del mismo día sí; a un día donde ya tiene clase, no', async () => {
    const vero = await makeStudent(db, 'Vero');
    await grantPackage(db, SISTEMA, { studentId: vero, typeKey: 'ilimitado' }, NOW);
    const b = await book(db, alumna(vero), { studentId: vero, classId: from }, NOW);
    const mismoDia = await makeClass(db, studio, '2026-11-25', '19:00');
    const r = await moveBooking(db, alumna(vero), { studentId: vero, bookingId: b.bookingId, toClassId: mismoDia }, NOW);
    await book(db, alumna(vero), { studentId: vero, classId: to }, NOW);
    const otra26 = await makeClass(db, studio, '2026-11-26', '08:00');
    await expect(moveBooking(db, alumna(vero), { studentId: vero, bookingId: r.bookingId, toClassId: otra26 }, NOW)).rejects.toThrow('Ese día ya tienes tu clase del Ilimitado.');
    expect(await statusOf(r.bookingId)).toBe('reservada');
  });

  it('con dos Ilimitados el tope del día es por alumna, no por paquete', async () => {
    const vero = await makeStudent(db, 'Vero');
    // El que vence después toma la clase del 26; el que vence antes, la del 25.
    await grantPackage(db, SISTEMA, { studentId: vero, typeKey: 'ilimitado' }, NOW);
    const del26 = await book(db, alumna(vero), { studentId: vero, classId: to }, NOW);
    const antes = await grantPackage(db, SISTEMA, { studentId: vero, typeKey: 'ilimitado', startsOn: '2026-11-20' }, NOW);
    const del25 = await book(db, alumna(vero), { studentId: vero, classId: from }, NOW);
    expect(del25.packageId).toBe(antes);
    expect(del26.packageId).not.toBe(antes);
    const otra26 = await makeClass(db, studio, '2026-11-26', '08:00');
    await expect(moveBooking(db, alumna(vero), { studentId: vero, bookingId: del25.bookingId, toClassId: otra26 }, NOW)).rejects.toThrow('Ese día ya tienes tu clase del Ilimitado.');
    expect(await statusOf(del25.bookingId)).toBe('reservada');
  });

  it('no a la misma clase ni a una que no existe', async () => {
    await expect(moveBooking(db, alumna(sofia), { studentId: sofia, bookingId: reserva, toClassId: from }, NOW)).rejects.toThrow('Elige una clase distinta a la que ya tienes.');
    await expect(moveBooking(db, alumna(sofia), { studentId: sofia, bookingId: reserva, toClassId: 'nada' }, NOW)).rejects.toThrow('Esa clase ya no está en el horario.');
  });

  it('el lugar que deja se le ofrece a la lista de espera', async () => {
    for (let i = 0; i < 4; i++) {
      const id = await makeStudent(db, `Llena ${i}`);
      await grantPackage(db, SISTEMA, { studentId: id, typeKey: '12' }, NOW);
      await book(db, alumna(id), { studentId: id, classId: from }, NOW);
    }
    const mariana = await makeStudent(db, 'Mariana');
    await grantPackage(db, SISTEMA, { studentId: mariana, typeKey: '12' }, NOW);
    const w = await joinWaitlist(db, alumna(mariana), { studentId: mariana, classId: from }, NOW);
    await moveBooking(db, alumna(sofia), { studentId: sofia, bookingId: reserva, toClassId: to }, NOW);
    const [e] = await db.select().from(waitlistEntry).where(eq(waitlistEntry.id, w.entryId));
    expect(e.status).toBe('ofrecida');
  });

  it('si esperaba en la fila de la clase nueva, sale de ella al cambiarse', async () => {
    // Una clase dentro de la última hora: el lugar que se libera ya no se aparta (es para todas).
    const temprano = at('2026-11-23', '09:00');
    const pronto = await makeClass(db, studio, '2026-11-23', '10:45');
    const llenas = await fillClass(db, pronto, temprano);
    const w = await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: pronto }, temprano);
    await cancelBooking(db, alumna(llenas[0].studentId), { studentId: llenas[0].studentId, bookingId: llenas[0].bookingId, expected: 'tarde' }, NOW);
    const r = await moveBooking(db, alumna(sofia), { studentId: sofia, bookingId: reserva, toClassId: pronto }, NOW);
    expect(r.reformerId).toBe(llenas[0].reformerId);
    const [e] = await db.select().from(waitlistEntry).where(eq(waitlistEntry.id, w.entryId));
    expect(e.status).toBe('aceptada');
  });

  it('se queda con el reformer que ya le apartaron en la clase nueva', async () => {
    const llenas = await fillClass(db, to, NOW);
    const w = await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: to }, NOW);
    await cancelBooking(db, alumna(llenas[0].studentId), { studentId: llenas[0].studentId, bookingId: llenas[0].bookingId }, NOW);
    const r = await moveBooking(db, alumna(sofia), { studentId: sofia, bookingId: reserva, toClassId: to }, NOW);
    expect(r.reformerId).toBe(llenas[0].reformerId);
    const [e] = await db.select().from(waitlistEntry).where(eq(waitlistEntry.id, w.entryId));
    expect(e.status).toBe('aceptada');
    expect(await statusOf(reserva)).toBe('cancelada');
  });

  it('si pide otro reformer, el que le apartaron pasa a la siguiente de la fila', async () => {
    const r5 = studio.reformers[4].id;
    await db.update(reformer).set({ inUse: false }).where(eq(reformer.id, r5));
    const llenas: { studentId: string; bookingId: string; reformerId: string }[] = [];
    for (let i = 0; i < 4; i++) {
      const id = await makeStudent(db, `Llena ${i}`);
      await grantPackage(db, SISTEMA, { studentId: id, typeKey: '12' }, NOW);
      llenas.push({ studentId: id, ...(await book(db, alumna(id), { studentId: id, classId: to }, NOW)) });
    }
    const mariana = await makeStudent(db, 'Mariana');
    await grantPackage(db, SISTEMA, { studentId: mariana, typeKey: '12' }, NOW);
    const ws = await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: to }, NOW);
    const wm = await joinWaitlist(db, alumna(mariana), { studentId: mariana, classId: to }, NOW);
    await cancelBooking(db, alumna(llenas[0].studentId), { studentId: llenas[0].studentId, bookingId: llenas[0].bookingId }, NOW);
    // El estudio vuelve a poner en uso el 5: queda libre sin que se le ofrezca a nadie.
    await db.update(reformer).set({ inUse: true }).where(eq(reformer.id, r5));
    const r = await moveBooking(db, alumna(sofia), { studentId: sofia, bookingId: reserva, toClassId: to, reformerId: r5 }, NOW);
    expect(r.reformerId).toBe(r5);
    const [es] = await db.select().from(waitlistEntry).where(eq(waitlistEntry.id, ws.entryId));
    expect(es.status).toBe('aceptada');
    const [em] = await db.select().from(waitlistEntry).where(eq(waitlistEntry.id, wm.entryId));
    expect(em).toMatchObject({ status: 'ofrecida', reformerId: llenas[0].reformerId });
  });

  it('una oferta vencida en la clase nueva no aparta su lugar', async () => {
    const llenas = await fillClass(db, to, NOW);
    const mariana = await makeStudent(db, 'Mariana');
    await grantPackage(db, SISTEMA, { studentId: mariana, typeKey: '12' }, NOW);
    const w = await joinWaitlist(db, alumna(mariana), { studentId: mariana, classId: to }, NOW);
    await cancelBooking(db, alumna(llenas[0].studentId), { studentId: llenas[0].studentId, bookingId: llenas[0].bookingId }, NOW);
    // Mariana no lo toma en sus 30 minutos: el lugar es para quien llegue primero.
    const r = await moveBooking(db, alumna(sofia), { studentId: sofia, bookingId: reserva, toClassId: to }, at('2026-11-23', '10:31'));
    expect(r.reformerId).toBe(llenas[0].reformerId);
    const [e] = await db.select().from(waitlistEntry).where(eq(waitlistEntry.id, w.entryId));
    expect(e.status).toBe('vencida');
    expect(await statusOf(reserva)).toBe('cancelada');
  });

  it('a una fecha después del vencimiento del primero, con uno en fila: el primero recupera su clase y el de la fila la gasta (regla 5, cambiada el 2026-12-04)', async () => {
    const lu = await makeStudent(db, 'Lu');
    // El de 3 empezó el 27 de octubre y vence el 26 de noviembre; el de 12 espera en fila y empieza el 27.
    const tres = await grantPackage(db, SISTEMA, { studentId: lu, typeKey: '3', startsOn: '2026-10-27' }, NOW);
    const doce = await grantPackage(db, SISTEMA, { studentId: lu, typeKey: '12' }, NOW);
    const fechas = async () => (await db.select({ s: studentPackage.startsOn, e: studentPackage.expiresOn }).from(studentPackage).where(eq(studentPackage.id, doce)))[0];
    expect(await fechas()).toEqual({ s: '2026-11-27', e: '2026-12-27' });
    const b = await book(db, alumna(lu), { studentId: lu, classId: from }, NOW);
    expect(b.packageId).toBe(tres);
    const despues = await makeClass(db, studio, '2026-11-28', '07:00');
    const r = await moveBooking(db, alumna(lu), { studentId: lu, bookingId: b.bookingId, toClassId: despues }, NOW);
    expect(r).toMatchObject({ packageId: doce, paquete: 'siguiente' });
    expect(await statusOf(b.bookingId)).toBe('cancelada');
    expect(await balanceOf(db, tres)).toBe(3);
    expect(await balanceOf(db, doce)).toBe(11);
    // La fila quedó acomodada: al de 3 le quedan clases, así que el de 12 sigue empezando al día siguiente de su vencimiento.
    expect(await fechas()).toEqual({ s: '2026-11-27', e: '2026-12-27' });
    // Y de regreso: del 28 (del de 12) al 25 (del de 3), la clase vuelve al de 3 y sale de «otro» paquete.
    const r2 = await moveBooking(db, alumna(lu), { studentId: lu, bookingId: r.bookingId, toClassId: await makeClass(db, studio, '2026-11-25', '07:00') }, NOW);
    expect(r2).toMatchObject({ packageId: tres, paquete: 'otro' });
    expect(await balanceOf(db, tres)).toBe(2);
    expect(await balanceOf(db, doce)).toBe(12);
  });

  it('si la clase que suelta era la que adelantaba al de la fila, la fila regresa a su lugar; y si no hay paquete, la fila se queda como estaba (regla 5)', async () => {
    const lu = await makeStudent(db, 'Lu');
    // El Ilimitado vence el 26 de noviembre; el de 12 espera en fila y empieza el 27.
    const ili = await grantPackage(db, SISTEMA, { studentId: lu, typeKey: 'ilimitado', startsOn: '2026-10-27' }, NOW);
    const doce = await grantPackage(db, SISTEMA, { studentId: lu, typeKey: '12' }, NOW);
    const fechas = async () => (await db.select({ s: studentPackage.startsOn, e: studentPackage.expiresOn }).from(studentPackage).where(eq(studentPackage.id, doce)))[0];
    // Las dos del 27 salen del de 12.
    const manana = await book(db, alumna(lu), { studentId: lu, classId: await makeClass(db, studio, '2026-11-27', '07:00') }, NOW);
    const b = await book(db, alumna(lu), { studentId: lu, classId: await makeClass(db, studio, '2026-11-27', '18:00') }, NOW);
    expect([manana.packageId, b.packageId]).toEqual([doce, doce]);
    // Una pausa del Ilimitado del 25 al 26 lo recorre al 28 (tarea 29): la de las 7 pasa al Ilimitado y la de las 6 PM ya
    // no cabe en su día, así que el de 12 queda jalado al 27 por ella.
    const p = await requestFreeze(db, alumna(lu), { studentId: lu, packageId: ili, fromDate: '2026-11-25', toDate: '2026-11-26', reason: 'viaje' }, NOW);
    await resolveFreeze(db, SISTEMA, { requestId: p.requestId, accept: true }, NOW);
    expect(await fechas()).toEqual({ s: '2026-11-27', e: '2026-12-27' });
    expect((await db.select({ p: booking.packageId }).from(booking).where(eq(booking.id, manana.bookingId)))[0].p).toBe(ili);
    expect(await balanceOf(db, doce)).toBe(11);
    // Al soltar la de las 6 PM, el de 12 regresa a empezar el 29: el Ilimitado cubre el 23, 24 y 28 (el 27 ya tiene su
    // clase); el de 12, el 29 y 30.
    expect((await loadCambio(db, lu, b.bookingId, NOW))?.fechas).toEqual(['2026-11-23', '2026-11-24', '2026-11-28', '2026-11-29', '2026-11-30']);
    // Al 25 (en la pausa del Ilimitado, antes del de 12): ninguno sirve y todo se deshace, la fila también. Lo que se lo
    // impide es la pausa (duda 2, decidido por el usuario el 2026-12-04).
    await expect(moveBooking(db, alumna(lu), { studentId: lu, bookingId: b.bookingId, toClassId: from }, NOW)).rejects.toThrow('Esa clase queda fuera de tu paquete: ese día está en pausa.');
    expect(await statusOf(b.bookingId)).toBe('reservada');
    expect(await fechas()).toEqual({ s: '2026-11-27', e: '2026-12-27' });
    expect(await balanceOf(db, doce)).toBe(11);
    // Al 28: sale del Ilimitado («otro») y el de 12 vuelve a empezar el 29.
    const r = await moveBooking(db, alumna(lu), { studentId: lu, bookingId: b.bookingId, toClassId: await makeClass(db, studio, '2026-11-28', '07:00') }, NOW);
    expect(r).toMatchObject({ packageId: ili, paquete: 'otro' });
    expect(await statusOf(b.bookingId)).toBe('cancelada');
    expect(await fechas()).toEqual({ s: '2026-11-29', e: '2026-12-29' });
    expect(await balanceOf(db, doce)).toBe(12);
  });
});
