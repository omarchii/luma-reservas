import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { notification, user } from '@/db/schema';
import { syncCatalog } from '@/lib/permissions/service';
import { createTestDb, makeMember } from './helpers/db';

describe('migración 0012', () => {
  it('user.support es false por defecto y el aviso puede guardar quién lo originó', async () => {
    const db = await createTestDb();
    await syncCatalog(db);
    const a = await makeMember(db);
    const b = await makeMember(db);
    const [u] = await db.select().from(user).where(eq(user.id, a.id));
    expect(u.support).toBe(false);
    const [n] = await db.insert(notification).values({ userId: a.id, actorId: b.id, message: 'x', href: '/panel' }).returning();
    expect(n.actorId).toBe(b.id);
    // Si se borra a quien lo originó, el aviso se queda, sin foto.
    await db.delete(user).where(eq(user.id, b.id));
    const [n2] = await db.select().from(notification).where(eq(notification.id, n.id));
    expect(n2.actorId).toBeNull();
  });
});
