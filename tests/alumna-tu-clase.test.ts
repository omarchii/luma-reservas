import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { booking, creditMovement } from '@/db/schema';
import { cambiarLugar, cancelar } from '@/lib/alumna/tu-clase';
import { book } from '@/lib/booking/book';
import { balanceOf } from '@/lib/booking/core';
import { grantPackage } from '@/lib/booking/packages';
import { UserFacingError } from '@/lib/errors';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';

const NOW = at('2026-11-23', '10:00');
let db: Db;
let studio: Studio;
let sofia: string;
let pkg: string;
let cls: string;
let reserva: string;
const statusOf = async (id: string) => (await db.select({ s: booking.status }).from(booking).where(eq(booking.id, id)))[0].s;

beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  sofia = await makeStudent(db);
  pkg = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
  cls = await makeClass(db, studio, '2026-11-25', '18:00');
  // Le toca el reformer 3 (el del centro).
  reserva = (await book(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW)).bookingId;
});

describe('cancelar desde la app', () => {
  it('a tiempo, la clase regresa', async () => {
    expect(await cancelar(db, sofia, { bookingId: reserva, expected: 'a_tiempo' }, at('2026-11-25', '12:00'))).toEqual({ kind: 'a_tiempo' });
    expect(await balanceOf(db, pkg)).toBe(12);
  });

  it('tarde, la clase se pierde una sola vez aunque toque dos veces', async () => {
    const tarde = at('2026-11-25', '15:00');
    expect(await cancelar(db, sofia, { bookingId: reserva, expected: 'tarde' }, tarde)).toEqual({ kind: 'tarde' });
    await expect(cancelar(db, sofia, { bookingId: reserva, expected: 'tarde' }, tarde)).rejects.toThrow('Esta reserva ya está cancelada.');
    expect(await balanceOf(db, pkg)).toBe(11);
    expect(await db.select().from(creditMovement).where(eq(creditMovement.bookingId, reserva))).toHaveLength(2);
  });

  it('si se hizo tarde mientras leía, no cancela y se le vuelve a preguntar', async () => {
    expect(await cancelar(db, sofia, { bookingId: reserva, expected: 'a_tiempo' }, at('2026-11-25', '12:01'))).toEqual({ kind: 'ya_es_tarde' });
    expect(await statusOf(reserva)).toBe('reservada');
    expect(await balanceOf(db, pkg)).toBe(11);
  });

  it('solo lo suyo, y con datos que tengan sentido', async () => {
    const mariana = await makeStudent(db, 'Mariana');
    await expect(cancelar(db, mariana, { bookingId: reserva, expected: 'a_tiempo' }, NOW)).rejects.toThrow('No encontramos esa reserva.');
    await expect(cancelar(db, sofia, { bookingId: reserva, expected: 'ya' }, NOW)).rejects.toBeInstanceOf(UserFacingError);
    await expect(cancelar(db, sofia, { expected: 'a_tiempo' }, NOW)).rejects.toBeInstanceOf(UserFacingError);
    expect(await statusOf(reserva)).toBe('reservada');
  });
});

describe('cambiar de lugar desde la app', () => {
  it('cambia al que eligió, sin tocar el saldo', async () => {
    expect(await cambiarLugar(db, sofia, { bookingId: reserva, reformerId: studio.reformers[0].id }, NOW)).toEqual({ kind: 'hecho', reformerNumber: 1 });
    expect(await balanceOf(db, pkg)).toBe(11);
  });

  it('si alguien lo tomó, se queda con el suyo', async () => {
    const mariana = await makeStudent(db, 'Mariana');
    await grantPackage(db, SISTEMA, { studentId: mariana, typeKey: '12' }, NOW);
    await book(db, alumna(mariana), { studentId: mariana, classId: cls, reformerId: studio.reformers[0].id }, NOW);
    expect(await cambiarLugar(db, sofia, { bookingId: reserva, reformerId: studio.reformers[0].id }, NOW)).toEqual({ kind: 'tomado' });
    expect((await db.select().from(booking).where(eq(booking.id, reserva)))[0].reformerId).toBe(studio.reformers[2].id);
  });

  it('hasta que empieza la clase, aunque ya sea tarde para cancelar', async () => {
    expect(await cambiarLugar(db, sofia, { bookingId: reserva, reformerId: studio.reformers[4].id }, at('2026-11-25', '17:00'))).toEqual({ kind: 'hecho', reformerNumber: 5 });
    await expect(cambiarLugar(db, sofia, { bookingId: reserva, reformerId: studio.reformers[0].id }, at('2026-11-25', '18:00'))).rejects.toThrow('Esta clase ya empezó.');
  });

  it('solo lo suyo', async () => {
    const mariana = await makeStudent(db, 'Mariana');
    await expect(cambiarLugar(db, mariana, { bookingId: reserva, reformerId: studio.reformers[0].id }, NOW)).rejects.toThrow('No encontramos esa reserva.');
    await expect(cambiarLugar(db, sofia, { bookingId: reserva }, NOW)).rejects.toBeInstanceOf(UserFacingError);
  });
});
