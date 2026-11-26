import { describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { booking } from '@/db/schema';
import { PLACE_CONSTRAINT, PlaceTakenError, assertActsFor, inBookingTx, lockClasses, pgConstraint } from '@/lib/booking/core';
import { notices } from '@/lib/booking/notices';
import { grantPackage } from '@/lib/booking/packages';
import { CONCURRENT_CHANGE, UserFacingError } from '@/lib/errors';
import { createTestDb } from './helpers/db';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio } from './helpers/booking';

const NOW = at('2026-11-23', '10:00');

/** Una base falsa cuya transacción falla con `code` las primeras `fails` veces. */
function flakyDb(fails: number, code = '40P01') {
  let calls = 0;
  const db = {
    transaction: async <T>(fn: (tx: never) => Promise<T>) => {
      calls++;
      if (calls <= fails) throw Object.assign(new Error('cruce'), { code });
      return fn(undefined as never);
    },
  } as unknown as Pick<Db, 'transaction'>;
  return { db, calls: () => calls };
}

describe('la transacción de reservas', () => {
  it('se repite si Postgres la corta por un cruce', async () => {
    const f = flakyDb(2);
    await expect(inBookingTx(f.db, async () => 'listo')).resolves.toBe('listo');
    expect(f.calls()).toBe(3);
  });

  it('si sigue chocando, sale un error amable', async () => {
    const f = flakyDb(99, '40001');
    const err = await inBookingTx(f.db, async () => 'listo').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(UserFacingError);
    expect((err as Error).message).toBe(CONCURRENT_CHANGE);
    expect(f.calls()).toBe(3);
  });

  it('otros errores salen tal cual y sin repetir', async () => {
    const f = flakyDb(99, '23503');
    await expect(inBookingTx(f.db, async () => 'listo')).rejects.toMatchObject({ code: '23503' });
    expect(f.calls()).toBe(1);
  });

  it('solo el choque del reformer se dice «lugar tomado»', async () => {
    const db = await createTestDb();
    const studio = await makeStudio(db);
    const sofia = await makeStudent(db);
    const ana = await makeStudent(db, 'Ana');
    const cls = await makeClass(db, studio, '2026-11-24', '18:00');
    const pSofia = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    const pAna = await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, NOW);
    const [r1, r2] = studio.reformers;
    await db.insert(booking).values({ studentId: sofia, classId: cls, reformerId: r1.id, packageId: pSofia });

    const raw = await db.insert(booking).values({ studentId: ana, classId: cls, reformerId: r1.id, packageId: pAna }).catch((e: unknown) => e);
    expect(pgConstraint(raw)).toBe(PLACE_CONSTRAINT);
    const sameReformer = inBookingTx(db, (tx) => tx.insert(booking).values({ studentId: ana, classId: cls, reformerId: r1.id, packageId: pAna }), { placeTaken: true });
    await expect(sameReformer).rejects.toBeInstanceOf(PlaceTakenError);

    const sameStudent = await inBookingTx(db, (tx) => tx.insert(booking).values({ studentId: sofia, classId: cls, reformerId: r2.id, packageId: pSofia }), { placeTaken: true }).catch((e: unknown) => e);
    expect(sameStudent).not.toBeInstanceOf(PlaceTakenError);
    expect(pgConstraint(sameStudent)).toBe('booking_class_student_idx');
  });
});

describe('quién actúa', () => {
  it('la alumna solo por sí misma; el equipo y el sistema, por cualquiera', () => {
    expect(() => assertActsFor(alumna('a'), 'a')).not.toThrow();
    expect(() => assertActsFor(alumna('a'), 'b')).toThrow(new UserFacingError('No encontramos lo que buscas.'));
    expect(() => assertActsFor(alumna('a'), 'b', 'No encontramos esa reserva.')).toThrow(new UserFacingError('No encontramos esa reserva.'));
    expect(() => assertActsFor({ kind: 'equipo', id: 'x' }, 'b')).not.toThrow();
    expect(() => assertActsFor(SISTEMA, 'b')).not.toThrow();
  });
});

describe('bloquear varias clases', () => {
  it('cada clase una vez y con el id tal como llegó', async () => {
    const db = await createTestDb();
    const studio = await makeStudio(db);
    const a = await makeClass(db, studio, '2026-11-24', '18:00');
    const b = await makeClass(db, studio, '2026-11-24', '19:00');
    const locked = await db.transaction((tx) => lockClasses(tx, [b, a, b]));
    expect([...locked.keys()]).toEqual([a, b].sort());
    expect(locked.get(a)?.id).toBe(a);
    expect(locked.get(b)?.id).toBe(b);
  });
});

describe('los avisos en singular', () => {
  it('no dice «1 clases»', () => {
    expect(notices.pocasClases('p', 1).title).toBe('Te queda 1 clase');
    expect(notices.pocasClases('p', 2).title).toBe('Te quedan 2 clases');
    expect(notices.paqueteVence('p', '2026-12-23', 1, 12).body).toBe('Te queda 1 de 12 clases');
    expect(notices.paqueteVence('p', '2026-12-23', 3, 12).body).toBe('Te quedan 3 de 12 clases');
    expect(notices.paqueteVence('p', '2026-12-23', 1, 1).body).toBe('Te queda 1 de 1 clase');
  });
});
