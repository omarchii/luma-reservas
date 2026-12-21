import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { creditMovement, freezeRequest, student, studentNotification, studentPackage } from '@/db/schema';
import { balanceOf, loadPackages, notifyStudent } from '@/lib/booking/core';
import { notices } from '@/lib/booking/notices';
import { grantPackage } from '@/lib/booking/packages';
import { createTestDb } from './helpers/db';
import { SISTEMA, alumna, at, makeStudent, makeStudio } from './helpers/booking';

let db: Db;
let sofia: string;
const NOW = at('2026-11-23', '10:00');

beforeEach(async () => {
  db = await createTestDb();
  await makeStudio(db);
  sofia = await makeStudent(db);
});

describe('dar un paquete', () => {
  it('empieza hoy, vence a los días de su vigencia y deja el movimiento de alta', async () => {
    const id = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    const [p] = await db.select().from(studentPackage).where(eq(studentPackage.id, id));
    expect(p).toMatchObject({ name: '12 clases', classes: 12, startsOn: '2026-11-23', expiresOn: '2026-12-23', origin: 'script' });
    const moves = await db.select().from(creditMovement);
    expect(moves).toHaveLength(1);
    expect(moves[0]).toMatchObject({ packageId: id, delta: 12, reason: 'alta', actorKind: 'sistema', actorId: null });
    expect(await balanceOf(db, id)).toBe(12);
  });

  it('puede empezar otro día', async () => {
    const id = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12', startsOn: '2026-12-01' }, NOW);
    const [p] = await db.select().from(studentPackage).where(eq(studentPackage.id, id));
    expect(p.expiresOn).toBe('2026-12-31');
  });

  it('el Ilimitado no cuenta clases', async () => {
    const id = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: 'ilimitado' }, NOW);
    const [p] = await db.select().from(studentPackage).where(eq(studentPackage.id, id));
    expect(p.classes).toBeNull();
    expect(await balanceOf(db, id)).toBe(0);
  });

  it('la clase muestra es una sola vez', async () => {
    await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: 'muestra' }, NOW);
    await expect(grantPackage(db, SISTEMA, { studentId: sofia, typeKey: 'muestra' }, NOW)).rejects.toThrow('La clase muestra es una sola vez.');
  });

  it('no existe el paquete o la alumna', async () => {
    await expect(grantPackage(db, SISTEMA, { studentId: sofia, typeKey: 'nada' }, NOW)).rejects.toThrow('Ese paquete no existe.');
    await db.update(student).set({ active: false }).where(eq(student.id, sofia));
    await expect(grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW)).rejects.toThrow('No encontramos tu cuenta.');
  });

  it('una alumna no se da un paquete, ni a sí misma', async () => {
    await expect(grantPackage(db, alumna(sofia) as never, { studentId: sofia, typeKey: '12' }, NOW)).rejects.toThrow('Ese paquete no existe.');
    expect(await db.select().from(studentPackage)).toHaveLength(0);
    expect(await db.select().from(creditMovement)).toHaveLength(0);
  });
});

describe('lo que leen las reglas', () => {
  it('cada paquete trae su saldo y sus pausas aceptadas', async () => {
    const id = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    await db.insert(freezeRequest).values([
      { packageId: id, studentId: sofia, fromDate: '2026-12-01', toDate: '2026-12-03', reason: 'viaje', status: 'aceptada' },
      { packageId: id, studentId: sofia, fromDate: '2026-12-10', toDate: '2026-12-11', reason: 'viaje', status: 'retirada' },
    ]);
    expect(await loadPackages(db, sofia)).toEqual([
      { id, name: '12 clases', classes: 12, startsOn: '2026-11-23', expiresOn: '2026-12-23', balance: 12, pauses: [{ from: '2026-12-01', to: '2026-12-03' }], followsId: null, validityDays: 30, grantedAt: expect.any(Number) },
    ]);
  });
});

describe('la bandeja', () => {
  it('el mismo aviso no se repite', async () => {
    await db.transaction(async (tx) => {
      await notifyStudent(tx, sofia, notices.meta(10, 25));
      await notifyStudent(tx, sofia, notices.meta(10, 25));
    });
    const rows = await db.select().from(studentNotification);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ kind: 'meta', title: 'Llegaste a 10 clases', body: 'Tu siguiente meta: 25 clases.', href: '/mis-clases/camino', dedupeKey: 'meta:10' });
  });

  it('la primera clase se dice distinto', () => {
    expect(notices.meta(1, 10).title).toBe('Tomaste tu primera clase');
    expect(notices.meta(100, null).body).toBe('');
  });
});
