import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { freezeRequest, student } from '@/db/schema';
import { grantPackage } from '@/lib/booking/packages';
import { isPgCode } from '@/lib/errors';
import { SISTEMA, at, makeStudent, makeStudio } from './helpers/booking';
import { createTestDb } from './helpers/db';

const isCheckViolation = (err: unknown) => isPgCode(err, '23514');
let db: Db;

beforeEach(async () => {
  db = await createTestDb();
});

describe('migración del 2d', () => {
  it('la alumna nace sin metas celebradas, y no se guarda un número negativo', async () => {
    const id = await makeStudent(db);
    const [s] = await db.select().from(student).where(eq(student.id, id));
    expect(s.celebratedGoal).toBe(0);
    await db.update(student).set({ celebratedGoal: 25 }).where(eq(student.id, id));
    await expect(db.update(student).set({ celebratedGoal: -1 }).where(eq(student.id, id))).rejects.toSatisfy(isCheckViolation);
  });

  it('una solicitud de pausa nace sin «Entendido»', async () => {
    await makeStudio(db);
    const sofia = await makeStudent(db);
    const pkg = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, at('2026-11-23', '10:00'));
    const [r] = await db.insert(freezeRequest).values({ packageId: pkg, studentId: sofia, fromDate: '2026-11-26', toDate: '2026-11-28', reason: 'viaje' }).returning();
    expect(r.seenAt).toBeNull();
    expect(r.reasonNote).toBeNull();
  });

  it('el texto del motivo solo con «Otro», y de 1 a 140 letras', async () => {
    await makeStudio(db);
    const sofia = await makeStudent(db);
    const pkg = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, at('2026-11-23', '10:00'));
    const fila = (reason: string, reasonNote: string | null) => ({ packageId: pkg, studentId: sofia, fromDate: '2026-11-26', toDate: '2026-11-28', reason, reasonNote, status: 'retirada' });
    await db.insert(freezeRequest).values(fila('otro', 'Exámenes finales'));
    await db.insert(freezeRequest).values(fila('otro', 'x'.repeat(140)));
    await expect(db.insert(freezeRequest).values(fila('viaje', 'Cancún'))).rejects.toSatisfy(isCheckViolation);
    await expect(db.insert(freezeRequest).values(fila('otro', ''))).rejects.toSatisfy(isCheckViolation);
    await expect(db.insert(freezeRequest).values(fila('otro', 'x'.repeat(141)))).rejects.toSatisfy(isCheckViolation);
  });
});
