import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { loadProfileData } from '@/app/panel/mi-perfil/profile-data';
import type { Db } from '@/db';
import { teamMember } from '@/db/schema';
import { seedContent } from '@/lib/content/seed';
import { syncCatalog } from '@/lib/permissions/service';
import { memoryStorage } from '@/lib/photos/storage';
import { getTeamMember, setTeamMemberVisible, updateTeamMember } from '@/lib/team/service';
import { createTestDb, makeMember } from './helpers/db';

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
  await seedContent(db);
});

async function coachDeGaby() {
  const coach = await makeMember(db, { role: 'coach' });
  const [gaby] = await db.select().from(teamMember).where(eq(teamMember.name, 'Gaby'));
  await db.update(teamMember).set({ userId: coach.id }).where(eq(teamMember.id, gaby.id));
  return { coach, gaby };
}

describe('Mi perfil: lo publicado', () => {
  it('trae lo que está hoy en la página aunque lo guardado sea distinto', async () => {
    const duena = await makeMember(db);
    const { coach, gaby } = await coachDeGaby();
    expect((await loadProfileData(db, coach))!.published).toEqual({ bio: gaby.bio, certification: gaby.certification, photoUrl: null });
    const m = (await getTeamMember(db, memoryStorage(), gaby.id))!;
    await updateTeamMember(db, duena, gaby.id, { name: m.name, role: m.role, certification: m.certification, bio: 'Bio nueva.', kind: m.kind, photoId: null }, { expectedVersion: m.version });
    const data = (await loadProfileData(db, coach))!;
    expect(data.member.bio).toBe('Bio nueva.');
    expect(data.published!.bio).toBe(gaby.bio);
  });

  it('si no está en la página publicada, no hay nada publicado que mostrar', async () => {
    const duena = await makeMember(db);
    const { coach, gaby } = await coachDeGaby();
    await setTeamMemberVisible(db, duena, gaby.id, false);
    const { refreshStartupPublication } = await import('@/lib/publish/startup');
    await refreshStartupPublication(db);
    expect((await loadProfileData(db, coach))!.published).toBeNull();
  });
});
