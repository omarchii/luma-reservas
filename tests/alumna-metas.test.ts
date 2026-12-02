import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { markGoalSeen, pendingGoal } from '@/lib/alumna/metas';
import { book } from '@/lib/booking/book';
import { closeFinishedClasses } from '@/lib/booking/clock';
import { notifyStudent } from '@/lib/booking/core';
import { notices } from '@/lib/booking/notices';
import { grantPackage } from '@/lib/booking/packages';
import { UserFacingError } from '@/lib/errors';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { createTestDb } from './helpers/db';

const NOW = at('2026-11-23', '10:00');
let db: Db;
let studio: Studio;
let sofia: string;

beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  sofia = await makeStudent(db);
  await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
});

describe('la meta que falta celebrar', () => {
  it('sin metas logradas, ninguna', async () => {
    expect(await pendingGoal(db, sofia)).toBeNull();
  });

  it('al terminar su primera clase, la primera; después de verla, ya no', async () => {
    const cls = await makeClass(db, studio, '2026-11-23', '18:00');
    await book(db, alumna(sofia), { studentId: sofia, classId: cls }, NOW);
    await closeFinishedClasses(db, at('2026-11-23', '19:00'));
    expect(await pendingGoal(db, sofia)).toEqual({ n: 1, siguiente: 10, desde: '2026-11-23', nombre: 'Sofía' });
    await markGoalSeen(db, sofia, { n: 1 });
    expect(await pendingGoal(db, sofia)).toBeNull();
  });

  it('si logró dos de golpe, se celebra la más alta', async () => {
    await notifyStudent(db, sofia, notices.meta(1, 10));
    await notifyStudent(db, sofia, notices.meta(10, 25));
    expect((await pendingGoal(db, sofia))?.n).toBe(10);
  });

  it('un número inventado no apaga las metas que siguen', async () => {
    await notifyStudent(db, sofia, notices.meta(10, 25));
    await markGoalSeen(db, sofia, { n: 50 });
    expect(await pendingGoal(db, sofia)).toBeNull();
    await notifyStudent(db, sofia, notices.meta(25, 50));
    expect((await pendingGoal(db, sofia))?.n).toBe(25);
  });

  it('marcar una que ya vio no la regresa', async () => {
    await notifyStudent(db, sofia, notices.meta(10, 25));
    await markGoalSeen(db, sofia, { n: 10 });
    await markGoalSeen(db, sofia, { n: 1 });
    expect(await pendingGoal(db, sofia)).toBeNull();
  });

  it('lo que no es una meta no se guarda', async () => {
    await expect(markGoalSeen(db, sofia, { n: 0 })).rejects.toBeInstanceOf(UserFacingError);
    await expect(markGoalSeen(db, sofia, {})).rejects.toBeInstanceOf(UserFacingError);
  });

  it('un aviso de meta con una clave rara no tumba la pantalla', async () => {
    await notifyStudent(db, sofia, { ...notices.meta(10, 25), dedupeKey: 'meta:diez' });
    expect(await pendingGoal(db, sofia)).toBeNull();
    await notifyStudent(db, sofia, notices.meta(1, 10));
    expect((await pendingGoal(db, sofia))?.n).toBe(1);
  });
});
