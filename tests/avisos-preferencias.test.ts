import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { getPrefs, savePrefs } from '@/lib/avisos/preferencias';
import { UserFacingError } from '@/lib/errors';
import { makeStudent } from './helpers/booking';
import { createTestDb } from './helpers/db';

let db: Db;
let sofia: string;
const NOW = new Date('2026-11-23T16:00:00Z');

beforeEach(async () => {
  db = await createTestDb();
  sofia = await makeStudent(db);
});

describe('los interruptores', () => {
  it('sin guardar nada, todo encendido', async () => {
    expect(await getPrefs(db, sofia)).toEqual({ email: true, app: true, recordatorio: true, lugar: true, paquete: true });
  });

  it('cambiar uno deja los demás como estaban', async () => {
    expect(await savePrefs(db, sofia, { email: false }, NOW)).toMatchObject({ email: false, app: true });
    await savePrefs(db, sofia, { recordatorio: false }, NOW);
    expect(await getPrefs(db, sofia)).toEqual({ email: false, app: true, recordatorio: false, lugar: true, paquete: true });
  });

  it('los de una alumna no tocan los de otra', async () => {
    const ana = await makeStudent(db, 'Ana');
    await savePrefs(db, sofia, { app: false }, NOW);
    expect((await getPrefs(db, ana)).app).toBe(true);
  });

  it.each([[{ email: 'no' }], [{ whatsapp: true }], [null], ['email']])('rechaza %j', async (raw) => {
    await expect(savePrefs(db, sofia, raw, NOW)).rejects.toThrow(new UserFacingError('No pudimos guardar tus avisos. Intenta de nuevo.'));
  });
});
