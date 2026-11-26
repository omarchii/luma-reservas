import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { booking, creditMovement, studentNotification, waitlistEntry } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { ClassFullError, PlaceTakenError, balanceOf } from '@/lib/booking/core';
import { moveBooking } from '@/lib/booking/move';
import { grantPackage } from '@/lib/booking/packages';
import { joinWaitlist } from '@/lib/booking/waitlist';
import { createTestDb } from './helpers/db';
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

  it('la clase nueva tiene que caber en el mismo paquete', async () => {
    // Un paquete que vence el 26 de noviembre: la clase del 27 queda fuera.
    const ana = await makeStudent(db, 'Ana');
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12', startsOn: '2026-10-27' }, NOW);
    const b = await book(db, alumna(ana), { studentId: ana, classId: from }, NOW);
    const fuera = await makeClass(db, studio, '2026-11-27', '07:00');
    await expect(moveBooking(db, alumna(ana), { studentId: ana, bookingId: b.bookingId, toClassId: fuera }, NOW)).rejects.toThrow('Esa clase queda fuera de tu paquete. Elige otra fecha.');
    expect(await statusOf(b.bookingId)).toBe('reservada');
  });

  it('con el Ilimitado: a otra hora del mismo día sí; a un día donde ya tiene clase, no', async () => {
    const vero = await makeStudent(db, 'Vero');
    await grantPackage(db, SISTEMA, { studentId: vero, typeKey: 'ilimitado' }, NOW);
    const b = await book(db, alumna(vero), { studentId: vero, classId: from }, NOW);
    const mismoDia = await makeClass(db, studio, '2026-11-25', '19:00');
    const r = await moveBooking(db, alumna(vero), { studentId: vero, bookingId: b.bookingId, toClassId: mismoDia }, NOW);
    await book(db, alumna(vero), { studentId: vero, classId: to }, NOW);
    const otra26 = await makeClass(db, studio, '2026-11-26', '08:00');
    await expect(moveBooking(db, alumna(vero), { studentId: vero, bookingId: r.bookingId, toClassId: otra26 }, NOW)).rejects.toThrow('Esa clase queda fuera de tu paquete. Elige otra fecha.');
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
    await expect(moveBooking(db, alumna(vero), { studentId: vero, bookingId: del25.bookingId, toClassId: otra26 }, NOW)).rejects.toThrow('Esa clase queda fuera de tu paquete. Elige otra fecha.');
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
});
