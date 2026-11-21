import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { photo, user } from '@/db/schema';
import { syncCatalog } from '@/lib/permissions/service';
import { createTestDb, makeMember } from './helpers/db';

describe('migración 0013', () => {
  it('user.photo_id empieza vacío, acepta una foto de cuenta y se vacía si la foto se borra', async () => {
    const db = await createTestDb();
    await syncCatalog(db);
    const a = await makeMember(db);
    const [u] = await db.select().from(user).where(eq(user.id, a.id));
    expect(u.photoId).toBeNull();
    const [p] = await db.insert(photo).values({ smallKey: 's', largeKey: 'l', width: 1, height: 1, purpose: 'cuenta' }).returning();
    await db.update(user).set({ photoId: p.id }).where(eq(user.id, a.id));
    expect((await db.select().from(user).where(eq(user.id, a.id)))[0].photoId).toBe(p.id);
    await db.delete(photo).where(eq(photo.id, p.id));
    expect((await db.select().from(user).where(eq(user.id, a.id)))[0].photoId).toBeNull();
  });

  it('una foto con un uso que no existe no se acepta', async () => {
    const db = await createTestDb();
    await expect(db.insert(photo).values({ smallKey: 's', largeKey: 'l', width: 1, height: 1, purpose: 'otra' })).rejects.toThrow();
  });
});
