import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { booking, classSession, creditMovement, packageType, reformer, student, studentNotification, studentPackage, teamMember, waitlistEntry } from '@/db/schema';
import { isUniqueViolation } from '@/lib/errors';
import { createTestDb } from './helpers/db';

let db: Db;
let ids: { a: string; b: string; cls: string; r1: string; r2: string; pkgA: string; pkgB: string };

beforeEach(async () => {
  db = await createTestDb();
  const a = randomUUID();
  const b = randomUUID();
  await db.insert(student).values([
    { id: a, name: 'Sofía', email: 'sofia@prueba.mx' },
    { id: b, name: 'Mariana', email: 'mariana@prueba.mx' },
  ]);
  const [coach] = await db.insert(teamMember).values({ name: 'Gaby', role: 'Instructora', kind: 'instructora', sortOrder: 1 }).returning();
  const [r1, r2] = await db.insert(reformer).values([{ number: 1 }, { number: 2 }]).returning();
  const [type] = await db.insert(packageType).values({ key: '12', name: '12 clases', priceCents: 210000, classes: 12, validityDays: 30, sortOrder: 1 }).returning();
  const [cls] = await db.insert(classSession).values({ localDate: '2026-11-25', startsAt: new Date('2026-11-25T12:00:00Z'), durationMinutes: 50, coachId: coach.id }).returning();
  const pkg = { typeId: type.id, name: type.name, classes: 12, startsOn: '2026-11-23', expiresOn: '2026-12-23', validityDays: 30, origin: 'script' };
  const [pkgA] = await db.insert(studentPackage).values({ ...pkg, studentId: a }).returning();
  const [pkgB] = await db.insert(studentPackage).values({ ...pkg, studentId: b }).returning();
  ids = { a, b, cls: cls.id, r1: r1.id, r2: r2.id, pkgA: pkgA.id, pkgB: pkgB.id };
});

describe('migración 0016', () => {
  it('trae los valores por defecto', async () => {
    const [s] = await db.select().from(student).where(eq(student.id, ids.a));
    expect(s.active).toBe(true);
    expect(s.emailVerified).toBe(false);
    const [c] = await db.select().from(classSession).where(eq(classSession.id, ids.cls));
    expect(c.status).toBe('programada');
    expect(c.closedAt).toBeNull();
    const [r] = await db.select().from(reformer).where(eq(reformer.id, ids.r1));
    expect(r.inUse).toBe(true);
  });

  it('no deja a dos personas en el mismo reformer de una clase', async () => {
    await db.insert(booking).values({ studentId: ids.a, classId: ids.cls, reformerId: ids.r1, packageId: ids.pkgA });
    const second = db.insert(booking).values({ studentId: ids.b, classId: ids.cls, reformerId: ids.r1, packageId: ids.pkgB });
    await expect(second).rejects.toSatisfy(isUniqueViolation);
  });

  it('no deja a una alumna reservar dos veces la misma clase', async () => {
    await db.insert(booking).values({ studentId: ids.a, classId: ids.cls, reformerId: ids.r1, packageId: ids.pkgA });
    const second = db.insert(booking).values({ studentId: ids.a, classId: ids.cls, reformerId: ids.r2, packageId: ids.pkgA });
    await expect(second).rejects.toSatisfy(isUniqueViolation);
  });

  it('una reserva cancelada suelta su reformer', async () => {
    const [b1] = await db.insert(booking).values({ studentId: ids.a, classId: ids.cls, reformerId: ids.r1, packageId: ids.pkgA }).returning();
    await db.update(booking).set({ status: 'cancelada' }).where(eq(booking.id, b1.id));
    await db.insert(booking).values({ studentId: ids.b, classId: ids.cls, reformerId: ids.r1, packageId: ids.pkgB });
    await db.insert(booking).values({ studentId: ids.a, classId: ids.cls, reformerId: ids.r2, packageId: ids.pkgA });
    expect(await db.select().from(booking)).toHaveLength(3);
  });

  it('una alumna está una sola vez en cada lista de espera, y la fila lleva su orden', async () => {
    const [w1] = await db.insert(waitlistEntry).values({ studentId: ids.a, classId: ids.cls }).returning();
    const [w2] = await db.insert(waitlistEntry).values({ studentId: ids.b, classId: ids.cls }).returning();
    expect(w2.position).toBeGreaterThan(w1.position);
    await expect(db.insert(waitlistEntry).values({ studentId: ids.a, classId: ids.cls })).rejects.toSatisfy(isUniqueViolation);
    await db.update(waitlistEntry).set({ status: 'retirada' }).where(eq(waitlistEntry.id, w1.id));
    await db.insert(waitlistEntry).values({ studentId: ids.a, classId: ids.cls });
  });

  it('un reformer solo se le ofrece a una persona a la vez', async () => {
    await db.insert(waitlistEntry).values({ studentId: ids.a, classId: ids.cls, status: 'ofrecida', reformerId: ids.r1 });
    const second = db.insert(waitlistEntry).values({ studentId: ids.b, classId: ids.cls, status: 'ofrecida', reformerId: ids.r1 });
    await expect(second).rejects.toSatisfy(isUniqueViolation);
  });

  it('los movimientos de clases no se editan ni se borran', async () => {
    const [m] = await db.insert(creditMovement).values({ packageId: ids.pkgA, studentId: ids.a, delta: 12, reason: 'alta', actorKind: 'sistema' }).returning();
    // Drizzle envuelve el error ("Failed query: …"); el texto del trigger viene en `cause`.
    const blocked = { cause: { message: expect.stringMatching(/no se editan ni se borran/) } };
    await expect(db.update(creditMovement).set({ delta: 99 }).where(eq(creditMovement.id, m.id))).rejects.toMatchObject(blocked);
    await expect(db.delete(creditMovement).where(eq(creditMovement.id, m.id))).rejects.toMatchObject(blocked);
    expect((await db.select().from(creditMovement))[0].delta).toBe(12);
  });

  it('el mismo aviso no entra dos veces a la bandeja', async () => {
    const n = { studentId: ids.a, kind: 'meta', title: 'Llegaste a 10 clases', href: '/mis-clases/camino', dedupeKey: 'meta:10' };
    await db.insert(studentNotification).values(n);
    await expect(db.insert(studentNotification).values(n)).rejects.toSatisfy(isUniqueViolation);
  });
});
