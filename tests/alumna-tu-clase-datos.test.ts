import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { cambiarLugar, cancelar } from '@/lib/alumna/tu-clase';
import { UserFacingError } from '@/lib/errors';
import { at, makeStudent } from './helpers/booking';
import { createTestDb } from './helpers/db';

const NOW = at('2026-11-23', '10:00');
let db: Db;
let sofia: string;

beforeEach(async () => {
  db = await createTestDb();
  sofia = await makeStudent(db);
});

describe('cancelar y cambiar de lugar con datos raros', () => {
  it('sin datos, el mensaje en español (deuda de la tarea 11)', async () => {
    for (const raw of [undefined, null, 'x']) {
      const a = await cancelar(db, sofia, raw, NOW).catch((e: unknown) => e);
      expect(a).toBeInstanceOf(UserFacingError);
      expect((a as Error).message).toBe('No encontramos esa reserva.');
      const b = await cambiarLugar(db, sofia, raw, NOW).catch((e: unknown) => e);
      expect(b).toBeInstanceOf(UserFacingError);
      expect((b as Error).message).toBe('Elige un lugar.');
    }
  });
});
