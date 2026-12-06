import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { booking, classSession } from '@/db/schema';
import { DEFAULT_BOOKING_RULES, bookingRulesSchema } from '@/lib/booking/rules';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio } from './helpers/booking';
import { book } from '@/lib/booking/book';
import { grantPackage } from '@/lib/booking/packages';
import { createTestDb } from './helpers/db';

let db: Db;
let cls: string;
let bookingId: string;
beforeEach(async () => {
  db = await createTestDb();
  const studio = await makeStudio(db);
  cls = await makeClass(db, studio, '2026-11-25', '08:00');
  const s = await makeStudent(db);
  await grantPackage(db, SISTEMA, { studentId: s, typeKey: '12' }, at('2026-11-23', '10:00'));
  bookingId = (await book(db, alumna(s), { studentId: s, classId: cls }, at('2026-11-23', '10:00'))).bookingId;
});

describe('columnas del panel (migración 0021)', () => {
  it('la lista solo acepta llegó o falta, y nace vacía', async () => {
    const [b] = await db.select().from(booking).where(eq(booking.id, bookingId));
    expect(b.attendance).toBeNull();
    await db.update(booking).set({ attendance: 'llego' }).where(eq(booking.id, bookingId));
    await expect(db.update(booking).set({ attendance: 'tarde' }).where(eq(booking.id, bookingId))).rejects.toThrow();
  });

  it('la nota de la clase va de 1 a 140 letras', async () => {
    await db.update(classSession).set({ staffNote: 'Trae la pelota chica' }).where(eq(classSession.id, cls));
    await expect(db.update(classSession).set({ staffNote: 'x'.repeat(141) }).where(eq(classSession.id, cls))).rejects.toThrow();
    await expect(db.update(classSession).set({ staffNote: '' }).where(eq(classSession.id, cls))).rejects.toThrow();
  });

  it('la clase nace sin mover', async () => {
    const [c] = await db.select().from(classSession).where(eq(classSession.id, cls));
    expect(c).toMatchObject({ movedAt: null, movedFrom: null, staffNote: null });
  });

  it('la coach pasa lista desde 30 minutos antes (ajuste nuevo)', () => {
    expect(DEFAULT_BOOKING_RULES.listaAbreMinutos).toBe(30);
  });

  it('la coach ve lo de salud hasta 2 días atrás (ajuste nuevo, de 0 a 30; decisión del usuario, 2026-12-06)', () => {
    expect(DEFAULT_BOOKING_RULES.saludDiasAtras).toBe(2);
    expect(bookingRulesSchema.safeParse({ saludDiasAtras: 0 }).success).toBe(true);
    expect(bookingRulesSchema.safeParse({ saludDiasAtras: 30 }).success).toBe(true);
    expect(bookingRulesSchema.safeParse({ saludDiasAtras: 31 }).success).toBe(false);
    expect(bookingRulesSchema.safeParse({ saludDiasAtras: -1 }).success).toBe(false);
  });
});
