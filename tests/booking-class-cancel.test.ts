import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { booking, classSession, creditMovement, studentNotification, waitlistEntry } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { cancelClass } from '@/lib/booking/class-cancel';
import { balanceOf } from '@/lib/booking/core';
import { grantPackage } from '@/lib/booking/packages';
import { joinWaitlist } from '@/lib/booking/waitlist';
import { createTestDb } from './helpers/db';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';

let db: Db;
let studio: Studio;
let cls: string;
const NOW = at('2026-11-23', '10:00');

beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  cls = await makeClass(db, studio, '2026-11-25', '18:00');
});

const avisosDe = async (kind: string) => (await db.select().from(studentNotification)).filter((n) => n.kind === kind);

describe('el estudio cancela una clase', () => {
  it('regresa todas las reservas, cierra la fila y avisa a cada alumna', async () => {
    const llena = await fillClass(db, cls, NOW);
    const sofia = await makeStudent(db, 'Sofía');
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    const w = await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    const r = await cancelClass(db, SISTEMA, { classId: cls, reason: '  La coach se enfermó  ' }, at('2026-11-25', '15:00'));
    expect(r.returned).toBe(5);
    const [c] = await db.select().from(classSession).where(eq(classSession.id, cls));
    expect(c).toMatchObject({ status: 'cancelada', cancelReason: 'La coach se enfermó' });
    const rows = await db.select().from(booking).where(eq(booking.classId, cls));
    expect(rows.every((b) => b.status === 'cancelada')).toBe(true);
    expect(await balanceOf(db, rows[0].packageId)).toBe(12);
    const avisos = await avisosDe('clase_cancelada');
    expect(avisos).toHaveLength(5);
    expect(avisos.map((n) => n.studentId).sort()).toEqual(llena.map((l) => l.studentId).sort());
    expect(avisos[0]).toMatchObject({ title: 'El estudio canceló tu clase', body: 'Mié 25 nov · 6:00 PM con Gaby. La clase regresó a tu paquete.' });
    const [e] = await db.select().from(waitlistEntry).where(eq(waitlistEntry.id, w.entryId));
    expect(e.status).toBe('vencida');
    // Cada reserva deja su movimiento de clase cancelada.
    const movs = (await db.select().from(creditMovement)).filter((m) => m.reason === 'clase_cancelada');
    expect(movs).toHaveLength(5);
    expect(movs.every((m) => m.delta === 1 && m.actorKind === 'sistema')).toBe(true);
  });

  it('regresa la clase aunque falten menos de 6 horas, y libera el día del Ilimitado', async () => {
    const vero = await makeStudent(db, 'Vero');
    const packageId = await grantPackage(db, SISTEMA, { studentId: vero, typeKey: 'ilimitado' }, NOW);
    await book(db, alumna(vero), { studentId: vero, classId: cls }, NOW);
    const r = await cancelClass(db, SISTEMA, { classId: cls }, at('2026-11-25', '17:30'));
    expect(r.returned).toBe(1);
    const movs = (await db.select().from(creditMovement)).filter((m) => m.reason === 'clase_cancelada');
    expect(movs).toMatchObject([{ packageId, studentId: vero, delta: 0 }]);
    expect(await avisosDe('clase_cancelada')).toHaveLength(1);
    const otra = await makeClass(db, studio, '2026-11-25', '19:00');
    await book(db, alumna(vero), { studentId: vero, classId: otra }, at('2026-11-25', '17:35'));
  });

  it('una reserva ya cancelada tarde no se toca: esa clase ya se había perdido', async () => {
    const llena = await fillClass(db, cls, NOW);
    await cancelBooking(db, alumna(llena[0].studentId), { studentId: llena[0].studentId, bookingId: llena[0].bookingId, expected: 'tarde' }, at('2026-11-25', '14:00'));
    const r = await cancelClass(db, SISTEMA, { classId: cls }, at('2026-11-25', '15:00'));
    expect(r.returned).toBe(4);
    const [b] = await db.select().from(booking).where(eq(booking.id, llena[0].bookingId));
    expect(b.status).toBe('cancelada_tarde');
    expect(await balanceOf(db, b.packageId)).toBe(11);
    const avisos = await avisosDe('clase_cancelada');
    expect(avisos.map((n) => n.studentId).sort()).toEqual(llena.slice(1).map((l) => l.studentId).sort());
  });

  it('una alumna que canceló y volvió a reservar recibe un solo aviso y recupera su clase', async () => {
    const sofia = await makeStudent(db, 'Sofía');
    const packageId = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    const first = await book(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    await cancelBooking(db, alumna(sofia), { studentId: sofia, bookingId: first.bookingId }, NOW);
    await book(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    expect(await cancelClass(db, SISTEMA, { classId: cls }, NOW)).toEqual({ returned: 1 });
    expect(await balanceOf(db, packageId)).toBe(12);
    expect(await avisosDe('clase_cancelada')).toHaveLength(1);
  });

  it('cierra una oferta en pie sin avisar «Se acabó el tiempo»', async () => {
    const llena = await fillClass(db, cls, NOW);
    const sofia = await makeStudent(db, 'Sofía');
    const packageId = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '3' }, NOW);
    const ana = await makeStudent(db, 'Ana');
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, NOW);
    const ws = await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    const wa = await joinWaitlist(db, alumna(ana), { studentId: ana, classId: cls }, NOW);
    const t = at('2026-11-24', '10:00');
    await cancelBooking(db, alumna(llena[0].studentId), { studentId: llena[0].studentId, bookingId: llena[0].bookingId }, t);
    const [offered] = await db.select().from(waitlistEntry).where(eq(waitlistEntry.id, ws.entryId));
    expect(offered.status).toBe('ofrecida');
    // La oferta sigue en pie (vence a las 10:30): al cancelar la clase se cierra sin aviso.
    const r = await cancelClass(db, SISTEMA, { classId: cls }, at('2026-11-24', '10:10'));
    expect(r.returned).toBe(4);
    const entries = await db.select().from(waitlistEntry).where(eq(waitlistEntry.classId, cls));
    expect(entries.map((e) => [e.id, e.status]).sort()).toEqual(
      [
        [ws.entryId, 'vencida'],
        [wa.entryId, 'vencida'],
      ].sort(),
    );
    expect(await avisosDe('tiempo_acabado')).toHaveLength(0);
    // Las que estaban en la fila no tenían reserva: no reciben el aviso de clase cancelada ni movimiento.
    const avisos = await avisosDe('clase_cancelada');
    expect(avisos.map((n) => n.studentId)).not.toContain(sofia);
    expect(avisos.map((n) => n.studentId)).not.toContain(ana);
    expect(await balanceOf(db, packageId)).toBe(3);
  });

  it('la oferta cerrada ya no aparta su clase: el lugar que se libera en otra clase se le ofrece', async () => {
    const otra = await makeClass(db, studio, '2026-11-25', '19:00');
    const llena = await fillClass(db, cls, NOW);
    const llenaOtra = await fillClass(db, otra, NOW);
    // Una sola clase: mientras tenga la oferta en `cls`, no puede apartar otro lugar.
    const sofia = await makeStudent(db, 'Sofía');
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: 'muestra' }, NOW);
    const enCls = await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    const enOtra = await joinWaitlist(db, alumna(sofia), { studentId: sofia, classId: otra }, NOW);
    const statusOf = async (id: string) => (await db.select().from(waitlistEntry).where(eq(waitlistEntry.id, id)))[0].status;
    const free = (l: { studentId: string; bookingId: string }, t: Date) => cancelBooking(db, alumna(l.studentId), { studentId: l.studentId, bookingId: l.bookingId }, t);

    await free(llena[0], at('2026-11-24', '10:00'));
    expect(await statusOf(enCls.entryId)).toBe('ofrecida');
    // Con la oferta en pie, el lugar que se libera en la otra clase no se le ofrece.
    await free(llenaOtra[0], at('2026-11-24', '10:05'));
    expect(await statusOf(enOtra.entryId)).toBe('esperando');

    await cancelClass(db, SISTEMA, { classId: cls }, at('2026-11-24', '10:10'));
    expect(await statusOf(enCls.entryId)).toBe('vencida');
    // Ya sin la oferta, el siguiente lugar que se libera en la otra clase sí es para ella.
    await free(llenaOtra[1], at('2026-11-24', '10:15'));
    expect(await statusOf(enOtra.entryId)).toBe('ofrecida');
  });

  it('no se cancela una clase que ya terminó, aunque el reloj todavía no la cierre; durante la clase, sí', async () => {
    // La clase de las 18:00 dura 50 minutos.
    await expect(cancelClass(db, SISTEMA, { classId: cls }, at('2026-11-25', '18:50'))).rejects.toThrow('Esta clase ya terminó.');
    expect(await cancelClass(db, SISTEMA, { classId: cls }, at('2026-11-25', '18:49'))).toEqual({ returned: 0 });
  });

  it('no se cancela una clase que el reloj ya cerró', async () => {
    await db.update(classSession).set({ closedAt: at('2026-11-25', '18:50') }).where(eq(classSession.id, cls));
    await expect(cancelClass(db, SISTEMA, { classId: cls }, at('2026-11-25', '18:30'))).rejects.toThrow('Esta clase ya terminó.');
    const [c] = await db.select().from(classSession).where(eq(classSession.id, cls));
    expect(c.status).toBe('programada');
  });

  it('una clase cancelada ya no se reserva ni se cancela otra vez', async () => {
    const llena = await fillClass(db, cls, NOW);
    await cancelClass(db, SISTEMA, { classId: cls }, NOW);
    const sofia = await makeStudent(db, 'Sofía');
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    await expect(book(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW)).rejects.toThrow('El estudio canceló esta clase.');
    await expect(cancelClass(db, SISTEMA, { classId: cls }, NOW)).rejects.toThrow('Esta clase ya estaba cancelada.');
    // La segunda vez no regresa nada de más ni repite avisos.
    expect(await balanceOf(db, (await db.select().from(booking).where(eq(booking.id, llena[0].bookingId)))[0].packageId)).toBe(12);
    expect(await avisosDe('clase_cancelada')).toHaveLength(5);
  });

  it('una alumna no cancela una clase', async () => {
    const llena = await fillClass(db, cls, NOW);
    const as = alumna(llena[0].studentId) as never;
    await expect(cancelClass(db, as, { classId: cls }, NOW)).rejects.toThrow('No encontramos esa clase.');
    const [c] = await db.select().from(classSession).where(eq(classSession.id, cls));
    expect(c.status).toBe('programada');
    expect((await db.select().from(booking).where(eq(booking.classId, cls))).every((b) => b.status === 'reservada')).toBe(true);
    expect(await avisosDe('clase_cancelada')).toHaveLength(0);
  });

  it('el equipo también la cancela, y una clase que no existe da un error amable', async () => {
    await expect(cancelClass(db, SISTEMA, { classId: 'no-es-una-clase' }, NOW)).rejects.toThrow('Esa clase ya no está en el horario.');
    const r = await cancelClass(db, { kind: 'equipo', id: 'u1' }, { classId: cls }, NOW);
    expect(r.returned).toBe(0);
    const [c] = await db.select().from(classSession).where(eq(classSession.id, cls));
    expect(c).toMatchObject({ status: 'cancelada', cancelReason: null });
  });
});
