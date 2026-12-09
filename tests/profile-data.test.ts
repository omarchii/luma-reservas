import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import { beforeEach, describe, expect, it } from 'vitest';
import { loadProfileData } from '@/app/panel/mi-perfil/profile-data';
import type { Db } from '@/db';
import { profileChangeRequest, publication, teamMember } from '@/db/schema';
import { seedContent } from '@/lib/content/seed';
import { approveProfileChange, submitProfileChange } from '@/lib/team/requests';
import { syncCatalog } from '@/lib/permissions/service';
import { storePhoto } from '@/lib/photos/service';
import { memoryStorage } from '@/lib/photos/storage';
import { createTeamMember, getTeamMember, setTeamMemberVisible, updateTeamMember } from '@/lib/team/service';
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
    expect((await loadProfileData(db, coach))!.publishedCard).toEqual({ name: gaby.name, role: gaby.role, bio: gaby.bio, certification: gaby.certification, photoUrl: null });
    const m = (await getTeamMember(db, memoryStorage(), gaby.id))!;
    await updateTeamMember(db, duena, gaby.id, { name: m.name, role: m.role, certification: m.certification, bio: 'Bio nueva.', kind: m.kind, photoId: null }, { expectedVersion: m.version });
    const data = (await loadProfileData(db, coach))!;
    expect(data.member.bio).toBe('Bio nueva.');
    expect(data.publishedCard!.bio).toBe(gaby.bio);
  });

  it('si no está en la página publicada, no hay nada publicado que mostrar', async () => {
    const duena = await makeMember(db);
    const { coach, gaby } = await coachDeGaby();
    await setTeamMemberVisible(db, duena, gaby.id, false);
    const { refreshStartupPublication } = await import('@/lib/publish/startup');
    await refreshStartupPublication(db);
    expect((await loadProfileData(db, coach))!.publishedCard).toBeNull();
  });

  it('con una foto nueva guardada, la publicada sigue siendo la de antes', async () => {
    const duena = await makeMember(db);
    const { coach, gaby } = await coachDeGaby();
    const m = (await getTeamMember(db, memoryStorage(), gaby.id))!;
    const img = await sharp({ create: { width: 900, height: 1200, channels: 3, background: '#fff' } }).jpeg().toBuffer();
    const p = await storePhoto(db, memoryStorage(), img, 'equipo', 'center', duena.id);
    await updateTeamMember(db, duena, gaby.id, { name: m.name, role: m.role, certification: m.certification, bio: m.bio, kind: m.kind, photoId: p.id }, { expectedVersion: m.version });
    const data = (await loadProfileData(db, coach))!;
    expect(data.member.photoUrl).not.toBeNull();
    expect(data.publishedCard!.photoUrl).toBeNull();
    expect(data.member.visible).toBe(true);
  });

  it('una ficha agregada después de la última publicación todavía no sale en la página', async () => {
    const duena = await makeMember(db);
    const coach = await makeMember(db, { role: 'coach' });
    const { id } = await createTeamMember(db, duena, { name: 'Nueva', role: 'Instructora', certification: 'Reformer', bio: 'Hola.', kind: 'instructora', photoId: null });
    await db.update(teamMember).set({ userId: coach.id }).where(eq(teamMember.id, id));
    const data = (await loadProfileData(db, coach))!;
    expect(data.publishedCard).toBeNull();
    expect(data.member.name).toBe('Nueva');
    expect(data.pendingTitle).toBe('Al publicarse saldrás así');
  });

  it('"Hoy en tu página" trae el nombre y el puesto publicados aunque en Equipo ya sean otros', async () => {
    const duena = await makeMember(db);
    const { coach, gaby } = await coachDeGaby();
    const m = (await getTeamMember(db, memoryStorage(), gaby.id))!;
    await updateTeamMember(db, duena, gaby.id, { name: 'Gabriela', role: 'Directora', certification: m.certification, bio: m.bio, kind: m.kind, photoId: null }, { expectedVersion: m.version });
    const data = (await loadProfileData(db, coach))!;
    expect(data.member.name).toBe('Gabriela');
    expect(data.publishedCard!.name).toBe(gaby.name);
    expect(data.publishedCard!.role).toBe(gaby.role);
    expect(data.pendingTitle).toBe('Al publicarse');
  });

  it('oculta, ya no sale en la página al momento (usuario, 2026-12-08): no hay tarjeta de hoy; al mostrarla, vuelve la publicada', async () => {
    const duena = await makeMember(db);
    const { coach, gaby } = await coachDeGaby();
    await setTeamMemberVisible(db, duena, gaby.id, false);
    const data = (await loadProfileData(db, coach))!;
    expect(data.member.visible).toBe(false);
    expect(data.publishedCard).toBeNull();
    await setTeamMemberVisible(db, duena, gaby.id, true);
    expect((await loadProfileData(db, coach))!.publishedCard!.name).toBe(gaby.name);
  });

  it('una solicitud aprobada mientras se publicaba (después de empezar) sigue sin estar en la página', async () => {
    const duena = await makeMember(db);
    const { coach, gaby } = await coachDeGaby();
    await submitProfileChange(db, coach, { bio: 'Bio aprobada.', certification: gaby.certification, photoId: null });
    const [req] = await db.select().from(profileChangeRequest);
    const [fresh] = await db.select().from(teamMember).where(eq(teamMember.id, gaby.id));
    await approveProfileChange(db, duena, req.id, {}, { seenUpdatedAt: req.updatedAt.toISOString(), seenMemberVersion: fresh.version });
    const [approved] = await db.select().from(profileChangeRequest);
    const at = (approved.reviewedAt ?? approved.updatedAt).getTime();
    // La copia se congeló una hora antes de aprobar y terminó una hora después.
    await db.update(publication).set({ startedAt: new Date(at - 3_600_000), finishedAt: new Date(at + 3_600_000) });
    expect((await loadProfileData(db, coach))!.approvedUnpublished).toBe(true);
  });
});
