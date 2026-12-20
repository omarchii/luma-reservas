import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { booking, creditMovement, studentNotification } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { CancelChangedError, cancelBooking, changeReformer } from '@/lib/booking/cancel';
import { NoCreditError, PlaceTakenError, balanceOf } from '@/lib/booking/core';
import { grantPackage } from '@/lib/booking/packages';
import { createTestDb } from './helpers/db';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';

let db: Db;
let studio: Studio;
let sofia: string;
let pkg: string;
let cls: string;
let reserva: string;
const NOW = at('2026-11-23', '10:00');
const statusOf = async (id: string) => (await db.select({ s: booking.status }).from(booking).where(eq(booking.id, id)))[0].s;

beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  sofia = await makeStudent(db);
  pkg = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
  cls = await makeClass(db, studio, '2026-11-25', '18:00');
  reserva = (await book(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW)).bookingId;
});

describe('cancelar', () => {
  it('hasta 6 horas antes, la clase regresa al paquete', async () => {
    const r = await cancelBooking(db, alumna(sofia), { studentId: sofia, bookingId: reserva }, at('2026-11-25', '12:00'));
    expect(r.kind).toBe('a_tiempo');
    expect(await statusOf(reserva)).toBe('cancelada');
    expect(await balanceOf(db, pkg)).toBe(12);
    const moves = await db.select().from(creditMovement).where(eq(creditMovement.bookingId, reserva));
    expect(moves.map((m) => [m.reason, m.delta]).sort()).toEqual([
      ['cancelacion', 1],
      ['reserva', -1],
    ]);
  });

  it('después, queda como cancelada tarde y la clase se pierde', async () => {
    const r = await cancelBooking(db, alumna(sofia), { studentId: sofia, bookingId: reserva, expected: 'tarde' }, at('2026-11-25', '12:01'));
    expect(r.kind).toBe('tarde');
    expect(await statusOf(reserva)).toBe('cancelada_tarde');
    expect(await balanceOf(db, pkg)).toBe(11);
    const moves = await db.select().from(creditMovement).where(eq(creditMovement.bookingId, reserva));
    expect(moves.find((m) => m.reason === 'cancelacion_tarde')?.delta).toBe(0);
  });

  it('cancelada, a tiempo o tarde, suelta el lugar', async () => {
    await cancelBooking(db, alumna(sofia), { studentId: sofia, bookingId: reserva, expected: 'tarde' }, at('2026-11-25', '17:00'));
    const mariana = await makeStudent(db, 'Mariana');
    await grantPackage(db, SISTEMA, { studentId: mariana, typeKey: '12' }, NOW);
    const r = await book(db, alumna(mariana), { studentId: mariana, classId: cls, reformerId: studio.reformers[2].id }, at('2026-11-25', '17:05'));
    expect(r.reformerNumber).toBe(3);
  });

  it('cuando la clase ya empezó no se cancela', async () => {
    await expect(cancelBooking(db, alumna(sofia), { studentId: sofia, bookingId: reserva }, at('2026-11-25', '18:00'))).rejects.toThrow('Esta clase ya empezó.');
    expect(await statusOf(reserva)).toBe('reservada');
  });

  it('no cancela la reserva de otra alumna ni una ya cancelada', async () => {
    const mariana = await makeStudent(db, 'Mariana');
    await expect(cancelBooking(db, alumna(mariana), { studentId: mariana, bookingId: reserva }, NOW)).rejects.toThrow('No encontramos esa reserva.');
    await cancelBooking(db, alumna(sofia), { studentId: sofia, bookingId: reserva }, NOW);
    // Tocó dos veces: se le dice que ya está cancelada y la clase no regresa dos veces.
    await expect(cancelBooking(db, alumna(sofia), { studentId: sofia, bookingId: reserva }, NOW)).rejects.toThrow('Esta reserva ya está cancelada.');
    expect(await balanceOf(db, pkg)).toBe(12);
    // Para otra alumna, la reserva cancelada de Sofía sigue sin existir.
    await expect(cancelBooking(db, alumna(mariana), { studentId: mariana, bookingId: reserva }, NOW)).rejects.toThrow('No encontramos esa reserva.');
  });

  it('una reserva que el reloj ya marcó (tomada o falta) dice que la clase ya empezó', async () => {
    for (const status of ['tomada', 'falta'] as const) {
      await db.update(booking).set({ status }).where(eq(booking.id, reserva));
      await expect(cancelBooking(db, alumna(sofia), { studentId: sofia, bookingId: reserva }, NOW)).rejects.toThrow('Esta clase ya empezó.');
      expect(await statusOf(reserva)).toBe(status);
    }
    expect(await balanceOf(db, pkg)).toBe(11);
  });

  it('una cancelada tarde tampoco se cancela otra vez', async () => {
    await cancelBooking(db, alumna(sofia), { studentId: sofia, bookingId: reserva, expected: 'tarde' }, at('2026-11-25', '15:00'));
    await expect(cancelBooking(db, alumna(sofia), { studentId: sofia, bookingId: reserva }, at('2026-11-25', '15:01'))).rejects.toThrow('Esta reserva ya está cancelada.');
    expect(await balanceOf(db, pkg)).toBe(11);
    expect(await db.select().from(creditMovement).where(eq(creditMovement.bookingId, reserva))).toHaveLength(2);
  });

  it('si le preguntamos «a tiempo» y al confirmar ya es tarde, no cancela', async () => {
    await expect(cancelBooking(db, alumna(sofia), { studentId: sofia, bookingId: reserva, expected: 'a_tiempo' }, at('2026-11-25', '12:01'))).rejects.toBeInstanceOf(CancelChangedError);
    expect(await statusOf(reserva)).toBe('reservada');
    expect(await balanceOf(db, pkg)).toBe(11);
    expect(await db.select().from(creditMovement).where(eq(creditMovement.bookingId, reserva))).toHaveLength(1);
  });

  it('si le preguntamos «a tiempo» y lo sigue siendo, la clase regresa', async () => {
    const r = await cancelBooking(db, alumna(sofia), { studentId: sofia, bookingId: reserva, expected: 'a_tiempo' }, at('2026-11-25', '12:00'));
    expect(r.kind).toBe('a_tiempo');
    expect(await balanceOf(db, pkg)).toBe(12);
  });

  it('si le preguntamos «tarde» y todavía es a tiempo, la clase regresa', async () => {
    const r = await cancelBooking(db, alumna(sofia), { studentId: sofia, bookingId: reserva, expected: 'tarde' }, at('2026-11-25', '11:00'));
    expect(r.kind).toBe('a_tiempo');
    expect(await balanceOf(db, pkg)).toBe(12);
  });

  it('la alumna sin «expected» cuenta como «a tiempo»: si ya es tarde, no cancela', async () => {
    await expect(cancelBooking(db, alumna(sofia), { studentId: sofia, bookingId: reserva }, at('2026-11-25', '12:01'))).rejects.toBeInstanceOf(CancelChangedError);
    expect(await statusOf(reserva)).toBe('reservada');
    expect(await balanceOf(db, pkg)).toBe(11);
    expect(await db.select().from(creditMovement).where(eq(creditMovement.bookingId, reserva))).toHaveLength(1);
  });

  it('la alumna sin «expected» y a tiempo cancela y la clase regresa', async () => {
    const r = await cancelBooking(db, alumna(sofia), { studentId: sofia, bookingId: reserva }, at('2026-11-25', '12:00'));
    expect(r.kind).toBe('a_tiempo');
    expect(await statusOf(reserva)).toBe('cancelada');
    expect(await balanceOf(db, pkg)).toBe(12);
  });

  it('el equipo sin «expected» cancela tarde sin preguntar', async () => {
    const r = await cancelBooking(db, { kind: 'equipo', id: 'u1' }, { studentId: sofia, bookingId: reserva }, at('2026-11-25', '12:01'));
    expect(r.kind).toBe('tarde');
    expect(await statusOf(reserva)).toBe('cancelada_tarde');
    expect(await balanceOf(db, pkg)).toBe(11);
  });

  it('una alumna no cancela por otra', async () => {
    const mariana = await makeStudent(db, 'Mariana');
    await expect(cancelBooking(db, alumna(mariana), { studentId: sofia, bookingId: reserva }, NOW)).rejects.toThrow('No encontramos esa reserva.');
    expect(await statusOf(reserva)).toBe('reservada');
    expect(await balanceOf(db, pkg)).toBe(11);
    expect(await db.select().from(creditMovement).where(eq(creditMovement.bookingId, reserva))).toHaveLength(1);
  });

  it('con el Ilimitado: a tiempo libera el día, tarde lo gasta', async () => {
    const vero = await makeStudent(db, 'Vero');
    await grantPackage(db, SISTEMA, { studentId: vero, typeKey: 'ilimitado' }, NOW);
    const manana = await makeClass(db, studio, '2026-11-25', '07:00');
    const b1 = (await book(db, alumna(vero), { studentId: vero, classId: manana }, NOW)).bookingId;
    await cancelBooking(db, alumna(vero), { studentId: vero, bookingId: b1 }, NOW);
    const b2 = (await book(db, alumna(vero), { studentId: vero, classId: cls }, NOW)).bookingId;
    await cancelBooking(db, alumna(vero), { studentId: vero, bookingId: b2, expected: 'tarde' }, at('2026-11-25', '15:00'));
    const otra = await makeClass(db, studio, '2026-11-25', '19:00');
    await expect(book(db, alumna(vero), { studentId: vero, classId: otra }, at('2026-11-25', '15:05'))).rejects.toBeInstanceOf(NoCreditError);
  });

  it('cancelar y volver a reservar no repite el aviso de pocas clases', async () => {
    const pocas = async () => (await db.select().from(studentNotification).where(eq(studentNotification.studentId, sofia))).filter((n) => n.kind === 'pocas_clases');
    // Ya tiene una reserva (le quedan 11): nueve más la dejan en 2.
    const ids: string[] = [];
    for (let i = 0; i < 9; i++) {
      const c = await makeClass(db, studio, '2026-11-24', `${String(7 + i).padStart(2, '0')}:00`);
      ids.push((await book(db, alumna(sofia), { studentId: sofia, classId: c }, NOW)).bookingId);
    }
    expect(await balanceOf(db, pkg)).toBe(2);
    expect(await pocas()).toHaveLength(1);
    await cancelBooking(db, alumna(sofia), { studentId: sofia, bookingId: ids[8] }, NOW);
    expect(await balanceOf(db, pkg)).toBe(3);
    const otra = await makeClass(db, studio, '2026-11-26', '07:00');
    await book(db, alumna(sofia), { studentId: sofia, classId: otra }, NOW);
    expect(await balanceOf(db, pkg)).toBe(2);
    expect(await pocas()).toHaveLength(1);
  });
});

describe('cambiar de reformer', () => {
  it('se cambia hasta que empieza la clase, sin tocar el saldo, sin aviso (lo hizo ella)', async () => {
    const r = await changeReformer(db, alumna(sofia), { studentId: sofia, bookingId: reserva, reformerId: studio.reformers[0].id }, at('2026-11-25', '17:59'));
    expect(r.reformerNumber).toBe(1);
    expect(await balanceOf(db, pkg)).toBe(11);
    const kinds = (await db.select().from(studentNotification)).map((n) => n.kind);
    expect(kinds).not.toContain('reserva_cambiada');
  });

  it('a un reformer ocupado, avisa del lugar tomado', async () => {
    const mariana = await makeStudent(db, 'Mariana');
    await grantPackage(db, SISTEMA, { studentId: mariana, typeKey: '12' }, NOW);
    const m = await book(db, alumna(mariana), { studentId: mariana, classId: cls }, NOW);
    await expect(changeReformer(db, alumna(sofia), { studentId: sofia, bookingId: reserva, reformerId: m.reformerId }, NOW)).rejects.toBeInstanceOf(PlaceTakenError);
  });

  it('al mismo reformer no hace nada', async () => {
    const r = await changeReformer(db, alumna(sofia), { studentId: sofia, bookingId: reserva, reformerId: studio.reformers[2].id }, NOW);
    expect(r.reformerNumber).toBe(3);
    expect((await db.select().from(studentNotification)).filter((n) => n.kind === 'reserva_cambiada')).toHaveLength(0);
  });

  it('con la clase empezada ya no', async () => {
    await expect(changeReformer(db, alumna(sofia), { studentId: sofia, bookingId: reserva, reformerId: studio.reformers[0].id }, at('2026-11-25', '18:00'))).rejects.toThrow('Esta clase ya empezó.');
  });

  it('una alumna no cambia el reformer de otra', async () => {
    const mariana = await makeStudent(db, 'Mariana');
    await expect(
      changeReformer(db, alumna(mariana), { studentId: sofia, bookingId: reserva, reformerId: studio.reformers[0].id }, NOW),
    ).rejects.toThrow('No encontramos esa reserva.');
    const [b] = await db.select().from(booking).where(eq(booking.id, reserva));
    expect(b.reformerId).toBe(studio.reformers[2].id);
    expect((await db.select().from(studentNotification)).filter((n) => n.kind === 'reserva_cambiada')).toHaveLength(0);
  });
});
