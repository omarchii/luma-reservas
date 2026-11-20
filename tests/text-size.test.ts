import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { getTextSize, setTextSize } from '@/lib/accounts/text-size';
import { syncCatalog } from '@/lib/permissions/service';
import { createTestDb, makeMember } from './helpers/db';

let db: Db;
beforeEach(async () => { db = await createTestDb(); await syncCatalog(db); });

describe('tamaño de letra', () => {
  it('empieza en normal y se guarda por persona', async () => {
    const a = await makeMember(db);
    const b = await makeMember(db, { name: 'Vero', role: 'coach' });
    expect(await getTextSize(db, a.id)).toBe('normal');
    await setTextSize(db, a, 'grande');
    expect(await getTextSize(db, a.id)).toBe('grande');
    expect(await getTextSize(db, b.id)).toBe('normal');
  });
  it('rechaza valores que no existen', async () => {
    const a = await makeMember(db);
    await expect(setTextSize(db, a, 'gigante')).rejects.toThrow('Revisa los datos.');
  });
});
