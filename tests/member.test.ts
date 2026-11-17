import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { user } from '@/db/schema';
import { loadMember } from '@/lib/member';
import { syncCatalog } from '@/lib/permissions/service';
import { createTestDb, makeMember } from './helpers/db';

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
});

describe('loadMember', () => {
  it('devuelve a una persona activa con sus permisos de la base', async () => {
    const m = await makeMember(db, { role: 'recepcion', permissions: ['cuentas.gestionar'] });
    const loaded = await loadMember(db, m.id);
    expect(loaded?.id).toBe(m.id);
    expect(loaded?.name).toBe(m.name);
    expect(loaded?.role).toBe('recepcion');
    expect([...(loaded?.permissions ?? [])]).toEqual(['cuentas.gestionar']);
  });

  it('devuelve null si la cuenta está desactivada', async () => {
    const m = await makeMember(db, { active: false });
    expect(await loadMember(db, m.id)).toBeNull();
  });

  it('devuelve null si la persona no existe', async () => {
    expect(await loadMember(db, 'no-existe')).toBeNull();
  });

  it('usa rol null si el rol guardado no es válido', async () => {
    const m = await makeMember(db);
    await db.update(user).set({ role: 'jefa-suprema' }).where(eq(user.id, m.id));
    expect((await loadMember(db, m.id))?.role).toBeNull();
  });
});
