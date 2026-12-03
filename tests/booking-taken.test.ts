import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { reformer, waitlistEntry } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { freeReformers, takenReformers } from '@/lib/booking/core';
import { grantPackage } from '@/lib/booking/packages';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio } from './helpers/booking';
import { createTestDb } from './helpers/db';

describe('la cuenta de lugares', () => {
  it('reservas en pie y ofertas; con `now`, una oferta vencida ya no aparta', async () => {
    const db = await createTestDb();
    const studio = await makeStudio(db);
    const now = at('2026-11-30', '07:12');
    const cls = await makeClass(db, studio, '2026-11-30', '10:00');
    const otra = await makeClass(db, studio, '2026-11-30', '18:00');
    const sofia = await makeStudent(db);
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, now);
    await book(db, alumna(sofia), { studentId: sofia, classId: cls, reformerId: studio.reformers[0].id }, now);
    const ana = await makeStudent(db, 'Ana');
    await db.insert(waitlistEntry).values({ id: randomUUID(), classId: cls, studentId: ana, status: 'ofrecida', reformerId: studio.reformers[4].id, offeredAt: now, offerExpiresAt: new Date(now.getTime() - 60_000) });

    const sinHora = await takenReformers(db, [cls, otra]);
    expect([...sinHora.get(cls)!].sort()).toEqual([studio.reformers[0].id, studio.reformers[4].id].sort());
    expect(sinHora.get(otra)!.size).toBe(0);
    expect([...(await takenReformers(db, [cls], { now })).get(cls)!]).toEqual([studio.reformers[0].id]);
    // reservar vence antes las ofertas de la clase (`expireDueOffers`); sin vencerla, la oferta sigue apartando.
    expect((await freeReformers(db, cls)).map((r) => r.number)).toEqual([2, 3, 4]);
    expect(await takenReformers(db, [])).toEqual(new Map());
  });

  it('con `now`, una oferta sin hora de vencimiento sigue apartando (el reloj nunca la vence)', async () => {
    const db = await createTestDb();
    const studio = await makeStudio(db);
    const now = at('2026-11-30', '07:12');
    const cls = await makeClass(db, studio, '2026-11-30', '10:00');
    const ana = await makeStudent(db, 'Ana');
    await db.insert(waitlistEntry).values({ id: randomUUID(), classId: cls, studentId: ana, status: 'ofrecida', reformerId: studio.reformers[1].id, offeredAt: now, offerExpiresAt: null });

    expect([...(await takenReformers(db, [cls], { now })).get(cls)!]).toEqual([studio.reformers[1].id]);
    expect([...(await takenReformers(db, [cls])).get(cls)!]).toEqual([studio.reformers[1].id]);
  });

  it('un reformer fuera de uso no es lugar', async () => {
    const db = await createTestDb();
    const studio = await makeStudio(db);
    const cls = await makeClass(db, studio, '2026-11-30', '10:00');
    await db.update(reformer).set({ inUse: false }).where(eq(reformer.number, 2));
    expect((await freeReformers(db, cls)).map((r) => r.number)).toEqual([1, 3, 4, 5]);
  });
});
