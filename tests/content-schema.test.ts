import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { profileChangeRequest, teamMember } from '@/db/schema';
import { syncCatalog } from '@/lib/permissions/service';
import { createTestDb, makeMember } from './helpers/db';

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
});

async function addTeam(name: string, userId: string | null = null) {
  const id = randomUUID();
  await db.insert(teamMember).values({ id, name, role: 'Instructora', kind: 'instructora', sortOrder: 1, userId });
  return id;
}

describe('tablas de contenido', () => {
  it('una cuenta se liga a una sola ficha', async () => {
    const coach = await makeMember(db, { role: 'coach' });
    await addTeam('Gaby', coach.id);
    await expect(addTeam('Vero', coach.id)).rejects.toThrow();
  });

  it('solo puede haber una solicitud en revisión por ficha', async () => {
    const id = await addTeam('Gaby');
    await db.insert(profileChangeRequest).values({ teamMemberId: id, status: 'en_revision', bio: 'uno' });
    await expect(db.insert(profileChangeRequest).values({ teamMemberId: id, status: 'en_revision', bio: 'dos' })).rejects.toThrow();
    await db.insert(profileChangeRequest).values({ teamMemberId: id, status: 'rechazada', bio: 'tres' });
  });
});
