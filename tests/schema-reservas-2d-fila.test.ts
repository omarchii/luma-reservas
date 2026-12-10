import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { eq, sql } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { freezeRequest, studentPackage } from '@/db/schema';
import { loadPackages } from '@/lib/booking/core';
import { grantPackage } from '@/lib/booking/packages';
import { isPgCode } from '@/lib/errors';
import { SISTEMA, at, makeStudent, makeStudio } from './helpers/booking';
import { createTestDb } from './helpers/db';

const NOW = at('2026-11-23', '10:00');
let db: Db;
let sofia: string;

beforeEach(async () => {
  db = await createTestDb();
  await makeStudio(db);
  sofia = await makeStudent(db);
});

/** La sentencia de la migración que rellena `validity_days` en los paquetes que ya existían. */
function relleno(): string {
  const dir = path.join(process.cwd(), 'drizzle');
  const file = readdirSync(dir).find((f) => f.endsWith('_reservas-2d-fila.sql'));
  if (!file) throw new Error('Falta la migración reservas-2d-fila');
  const stmt = readFileSync(path.join(dir, file), 'utf8')
    .split('--> statement-breakpoint')
    .map((s) => s.trim())
    .find((s) => s.startsWith('UPDATE "student_package"'));
  if (!stmt) throw new Error('La migración no trae el relleno');
  return stmt;
}

describe('migración de la fila (2d)', () => {
  it('un paquete guarda los días de su vigencia y nace sin esperar a nadie', async () => {
    const id = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    const [p] = await db.select().from(studentPackage).where(eq(studentPackage.id, id));
    expect(p).toMatchObject({ validityDays: 30, followsId: null });
    expect(await loadPackages(db, sofia)).toEqual([
      { id, name: '12 clases', classes: 12, startsOn: '2026-11-23', expiresOn: '2026-12-23', balance: 12, pauses: [], followsId: null, validityDays: 30, grantedAt: expect.any(Number) },
    ]);
  });

  it('solo espera a un paquete que existe', async () => {
    const id = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    await expect(
      db.update(studentPackage).set({ followsId: '00000000-0000-4000-8000-000000000000' }).where(eq(studentPackage.id, id)),
    ).rejects.toSatisfy((e: unknown) => isPgCode(e, '23503'));
  });

  it('una pausa puede quedar «quitada», con la hora en que la quitó; otro estado no', async () => {
    const id = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    const fila = { packageId: id, studentId: sofia, fromDate: '2026-12-01', toDate: '2026-12-05', reason: 'viaje' };
    const [r] = await db.insert(freezeRequest).values({ ...fila, status: 'quitada', liftedAt: NOW }).returning();
    expect(r).toMatchObject({ status: 'quitada', liftedAt: NOW });
    await expect(db.insert(freezeRequest).values({ ...fila, status: 'borrada' })).rejects.toSatisfy((e: unknown) => isPgCode(e, '23514'));
  });

  it('el relleno: los días entre inicio y vencimiento, menos los de sus pausas aceptadas', async () => {
    const id = await grantPackage(db, SISTEMA, { studentId: sofia, typeKey: '12' }, NOW);
    // Como un paquete de antes de la migración: del 23 nov al 23 dic, con una pausa aceptada de 5 días que lo llevó al 28.
    await db.update(studentPackage).set({ expiresOn: '2026-12-28', validityDays: 0 }).where(eq(studentPackage.id, id));
    await db.insert(freezeRequest).values([
      { packageId: id, studentId: sofia, fromDate: '2026-12-01', toDate: '2026-12-05', reason: 'viaje', status: 'aceptada' },
      { packageId: id, studentId: sofia, fromDate: '2026-12-10', toDate: '2026-12-11', reason: 'viaje', status: 'no_aceptada' },
    ]);
    await db.execute(sql.raw(relleno()));
    const [p] = await db.select().from(studentPackage).where(eq(studentPackage.id, id));
    expect(p.validityDays).toBe(30);
  });
});
