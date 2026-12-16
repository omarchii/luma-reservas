import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { booking, classSession, creditMovement, reformer, setting, studentNotification, waitlistEntry } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { ClassFullError, NoCreditError, PlaceTakenError, balanceOf } from '@/lib/booking/core';
import { grantPackage } from '@/lib/booking/packages';
import { BOOKING_RULES_KEY, DEFAULT_BOOKING_RULES, type BookingRules } from '@/lib/booking/rules';
import { joinWaitlist } from '@/lib/booking/waitlist';
import { createTestDb } from './helpers/db';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';

let db: Db;
let studio: Studio;
let sofia: string;
let pkg: string;
let cls: string;
const NOW = at('2026-11-23', '10:00');

beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  sofia = await makeStudent(db);
  pkg = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
  cls = await makeClass(db, studio, '2026-11-25', '07:00');
});

const reformerId = (n: number) => studio.reformers[n - 1].id;
const setRules = (r: Partial<BookingRules>) => db.insert(setting).values({ key: BOOKING_RULES_KEY, value: { ...DEFAULT_BOOKING_RULES, ...r } });

describe('reservar', () => {
  it('aparta el reformer sugerido y descuenta una clase; sin aviso: ya está en Mis clases', async () => {
    const r = await book(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    expect(r.reformerNumber).toBe(3);
    expect(r.packageId).toBe(pkg);
    expect(await balanceOf(db, pkg)).toBe(11);
    const [b] = await db.select().from(booking).where(eq(booking.id, r.bookingId));
    expect(b).toMatchObject({ studentId: sofia, classId: cls, status: 'reservada' });
    const [m] = await db.select().from(creditMovement).where(eq(creditMovement.bookingId, r.bookingId));
    expect(m).toMatchObject({ delta: -1, reason: 'reserva', actorKind: 'alumna', actorId: sofia });
    expect(await db.select().from(studentNotification)).toEqual([]);
  });

  it('si reserva el estudio por ella, sí le deja «Reserva confirmada»', async () => {
    const r = await book(db, SISTEMA, { studentId: sofia, classId: cls }, NOW);
    expect(r.reformerNumber).toBe(3);
    const [n] = await db.select().from(studentNotification);
    expect(n).toMatchObject({ kind: 'reserva_hecha', title: 'Reserva confirmada', body: 'Mié 25 nov · 7:00 AM con Gaby · Reformer 3' });
  });

  it('respeta el reformer que eligió', async () => {
    const r = await book(db, alumna(sofia), { studentId: sofia, classId: cls, reformerId: reformerId(5) }, NOW);
    expect(r.reformerNumber).toBe(5);
  });

  it('si otra tomó ese reformer, avisa del lugar tomado y no descuenta', async () => {
    const mariana = await makeStudent(db, 'Mariana');
    const pkgM = await grantPackage(db, SISTEMA, { studentId: mariana, typeKey: '12' }, NOW);
    await book(db, alumna(sofia), { studentId: sofia, classId: cls, reformerId: reformerId(3) }, NOW);
    await expect(book(db, alumna(mariana), { studentId: mariana, classId: cls, reformerId: reformerId(3) }, NOW)).rejects.toBeInstanceOf(PlaceTakenError);
    expect(await balanceOf(db, pkgM)).toBe(12);
    const r = await book(db, alumna(mariana), { studentId: mariana, classId: cls }, NOW);
    expect(r.reformerNumber).toBe(2);
  });

  it('un reformer fuera de uso no se puede reservar', async () => {
    await db.update(reformer).set({ inUse: false }).where(eq(reformer.id, reformerId(5)));
    await expect(book(db, alumna(sofia), { studentId: sofia, classId: cls, reformerId: reformerId(5) }, NOW)).rejects.toBeInstanceOf(PlaceTakenError);
  });

  it('con los 5 lugares tomados, la clase está llena', async () => {
    for (let i = 0; i < 5; i++) {
      const id = await makeStudent(db, `Alumna ${i}`);
      await grantPackage(db, SISTEMA, { studentId: id, typeKey: '12' }, NOW);
      await book(db, alumna(id), { studentId: id, classId: cls }, NOW);
    }
    await expect(book(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW)).rejects.toBeInstanceOf(ClassFullError);
  });

  it('sin paquete no reserva', async () => {
    const nueva = await makeStudent(db, 'Nueva');
    await expect(book(db, alumna(nueva), { studentId: nueva, classId: cls }, NOW)).rejects.toBeInstanceOf(NoCreditError);
  });

  it('no reserva una clase fuera de la vigencia de su paquete', async () => {
    const lejos = await makeClass(db, studio, '2026-12-24', '07:00');
    await expect(book(db, alumna(sofia), { studentId: sofia, classId: lejos }, at('2026-12-20', '10:00'))).rejects.toBeInstanceOf(NoCreditError);
  });

  it('el Ilimitado reserva una clase por día y no cuenta clases', async () => {
    const vero = await makeStudent(db, 'Vero');
    const ili = await grantPackage(db, SISTEMA, { studentId: vero, typeKey: 'ilimitado' }, NOW);
    const tarde = await makeClass(db, studio, '2026-11-25', '18:00');
    const otroDia = await makeClass(db, studio, '2026-11-26', '07:00');
    await book(db, alumna(vero), { studentId: vero, classId: cls }, NOW);
    await expect(book(db, alumna(vero), { studentId: vero, classId: tarde }, NOW)).rejects.toBeInstanceOf(NoCreditError);
    await book(db, alumna(vero), { studentId: vero, classId: otroDia }, NOW);
    expect(await balanceOf(db, ili)).toBe(0);
  });

  it('con dos paquetes usa el que vence primero', async () => {
    const tres = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '3', startsOn: '2026-11-10' }, NOW);
    const r = await book(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    expect(r.packageId).toBe(tres);
    expect(await balanceOf(db, tres)).toBe(2);
    expect(await balanceOf(db, pkg)).toBe(12);
  });

  it('avisa una vez cuando le quedan 2 clases', async () => {
    const ana = await makeStudent(db, 'Ana');
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '3' }, NOW);
    await book(db, alumna(ana), { studentId: ana, classId: cls }, NOW);
    const rows = await db.select().from(studentNotification).where(eq(studentNotification.studentId, ana));
    expect(rows.map((n) => n.kind).sort()).toEqual(['pocas_clases']);
    expect(rows.find((n) => n.kind === 'pocas_clases')?.title).toBe('Te quedan 2 clases');
  });

  it('no reserva dos veces la misma clase', async () => {
    await book(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    await expect(book(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW)).rejects.toThrow('Ya tienes lugar en esta clase.');
    expect(await balanceOf(db, pkg)).toBe(11);
  });

  it('todavía no abre, ya empezó o la canceló el estudio', async () => {
    const lejos = await makeClass(db, studio, '2026-12-02', '07:00');
    await expect(book(db, alumna(sofia), { studentId: sofia, classId: lejos }, NOW)).rejects.toThrow('Esta clase se abre 7 días antes.');
    await expect(book(db, alumna(sofia), { studentId: sofia, classId: cls }, at('2026-11-25', '07:00'))).rejects.toThrow('Esta clase ya empezó.');
    await db.update(classSession).set({ status: 'cancelada' }).where(eq(classSession.id, cls));
    await expect(book(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW)).rejects.toThrow('El estudio canceló esta clase.');
  });

  it('si la reserva cierra antes de la clase, no dice que ya empezó', async () => {
    await setRules({ cierraMinutos: 30 });
    await expect(book(db, alumna(sofia), { studentId: sofia, classId: cls }, at('2026-11-25', '06:30'))).rejects.toThrow('Ya no se puede reservar esta clase.');
    await expect(book(db, alumna(sofia), { studentId: sofia, classId: cls }, at('2026-11-25', '07:00'))).rejects.toThrow('Esta clase ya empezó.');
    const r = await book(db, alumna(sofia), { studentId: sofia, classId: cls }, at('2026-11-25', '06:29'));
    expect(r.packageId).toBe(pkg);
  });

  it('con un solo día de anticipación lo dice en singular', async () => {
    await setRules({ abreDias: 1 });
    const pasado = await makeClass(db, studio, '2026-11-25', '19:00');
    await expect(book(db, alumna(sofia), { studentId: sofia, classId: pasado }, NOW)).rejects.toThrow('Esta clase se abre 1 día antes.');
  });

  it('si el estudio sube la línea de pocas clases, el paquete que ya estaba abajo también recibe su aviso, una vez', async () => {
    const pocas = async () => (await db.select().from(studentNotification).where(eq(studentNotification.studentId, sofia))).filter((n) => n.kind === 'pocas_clases');
    for (let i = 0; i < 3; i++) await book(db, alumna(sofia), { studentId: sofia, classId: await makeClass(db, studio, '2026-11-24', `0${7 + i}:00`) }, NOW);
    expect(await balanceOf(db, pkg)).toBe(9);
    expect(await pocas()).toHaveLength(0);
    await setRules({ pocasClases: 10 });
    await book(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    expect((await pocas()).map((n) => n.title)).toEqual(['Te quedan 8 clases']);
    await book(db, alumna(sofia), { studentId: sofia, classId: await makeClass(db, studio, '2026-11-26', '07:00') }, NOW);
    expect(await pocas()).toHaveLength(1);
  });

  it('con la última clase del paquete no avisa de pocas clases', async () => {
    const ana = await makeStudent(db, 'Ana');
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: 'muestra' }, NOW);
    await book(db, alumna(ana), { studentId: ana, classId: cls }, NOW);
    const kinds = (await db.select().from(studentNotification).where(eq(studentNotification.studentId, ana))).map((n) => n.kind);
    expect(kinds).toEqual([]);
  });

  it('una clase que no existe', async () => {
    await expect(book(db, alumna(sofia), { studentId: sofia, classId: 'no-es-un-id' }, NOW)).rejects.toThrow('Esa clase ya no está en el horario.');
  });

  it('una alumna no reserva por otra', async () => {
    const mariana = await makeStudent(db, 'Mariana');
    const pkgM = await grantPackage(db, SISTEMA, { studentId: mariana, typeKey: '12' }, NOW);
    await expect(book(db, alumna(sofia), { studentId: mariana, classId: cls }, NOW)).rejects.toThrow('No encontramos tu cuenta.');
    expect(await db.select().from(booking)).toHaveLength(0);
    expect(await db.select().from(studentNotification)).toHaveLength(0);
    expect(await balanceOf(db, pkgM)).toBe(12);
    expect(await balanceOf(db, pkg)).toBe(12);
  });

  it('con la clase llena salvo el reformer que ya le apartaron, reserva ese', async () => {
    const llenas = await fillClass(db, cls, NOW);
    const w = await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    await cancelBooking(db, alumna(llenas[0].studentId), { studentId: llenas[0].studentId, bookingId: llenas[0].bookingId }, NOW);
    const r = await book(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    expect(r.reformerId).toBe(llenas[0].reformerId);
    expect(await balanceOf(db, pkg)).toBe(11);
    const [e] = await db.select().from(waitlistEntry).where(eq(waitlistEntry.id, w.entryId));
    expect(e.status).toBe('aceptada');
  });

  it('también si pide justo el reformer que le apartaron', async () => {
    const llenas = await fillClass(db, cls, NOW);
    await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    await cancelBooking(db, alumna(llenas[0].studentId), { studentId: llenas[0].studentId, bookingId: llenas[0].bookingId }, NOW);
    const r = await book(db, alumna(sofia), { studentId: sofia, classId: cls, reformerId: llenas[0].reformerId }, NOW);
    expect(r.reformerId).toBe(llenas[0].reformerId);
  });
});
