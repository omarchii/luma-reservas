import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { photo, profileChangeRequest, teamMember, user } from '@/db/schema';
import { syncCatalog } from '@/lib/permissions/service';
import { createTestDb, makeMember } from './helpers/db';

describe('migración 0010', () => {
  it('trae las columnas nuevas con sus valores por defecto', async () => {
    const db = await createTestDb();
    await syncCatalog(db);
    const m = await makeMember(db);
    const [u] = await db.select().from(user).where(eq(user.id, m.id));
    expect(u.passwordChangedAt).toBeNull();
    expect(u.emailOnRequests).toBe(true);
    const [t] = await db.insert(teamMember).values({ name: 'Gaby', role: 'Instructora', kind: 'instructora', sortOrder: 1 }).returning();
    expect(t.removedAt).toBeNull();
    const [p] = await db.insert(photo).values({ smallKey: 'a', largeKey: 'b', width: 3, height: 4, purpose: 'equipo' }).returning();
    expect(p.originalKey).toBeNull();
    const [r] = await db.insert(profileChangeRequest).values({ teamMemberId: t.id, status: 'en_revision', bio: 'x' }).returning();
    expect(r.before).toBeNull();
  });
});
