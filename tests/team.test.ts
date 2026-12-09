import { desc, eq } from 'drizzle-orm';
import sharp from 'sharp';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { auditLog, profileChangeRequest, teamMember } from '@/db/schema';
import { ConflictError } from '@/lib/errors';
import { listNotifications } from '@/lib/notifications/service';
import { storePhoto } from '@/lib/photos/service';
import { memoryStorage } from '@/lib/photos/storage';
import { syncCatalog } from '@/lib/permissions/service';
import { submitProfileChange } from '@/lib/team/requests';
import { createTeamMember, getTeamMember, listTeam, removeTeamMember, reorderTeam, restoreTeamMember, setTeamMemberVisible, updateTeamMember } from '@/lib/team/service';
import { createTestDb, makeMember } from './helpers/db';

let db: Db;
const storage = memoryStorage();
beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
});

const gaby = { name: 'Gaby', role: 'Instructora', certification: 'Pilates Reformer · Avalada por la SEP', bio: 'Combina fuerza y flexibilidad.', kind: 'instructora', photoId: null };

async function lastAudit() {
  const [a] = await db.select().from(auditLog).orderBy(desc(auditLog.createdAt), desc(auditLog.id)).limit(1);
  return a;
}

async function auditCount() {
  return (await db.select().from(auditLog)).length;
}

describe('equipo', () => {
  it('agrega al final y lista en orden', async () => {
    const duena = await makeMember(db);
    await createTeamMember(db, duena, gaby);
    await createTeamMember(db, duena, { ...gaby, name: 'Vero' });
    const team = await listTeam(db, storage);
    expect(team.map((t) => [t.name, t.sortOrder])).toEqual([['Gaby', 1], ['Vero', 2]]);
    expect(await lastAudit()).toMatchObject({ action: 'equipo.crear', entity: 'equipo', summary: 'Agregó a Vero al equipo' });
  });

  it('respeta los límites de texto en el servidor', async () => {
    const duena = await makeMember(db);
    const err = await createTeamMember(db, duena, { ...gaby, bio: 'x'.repeat(181) }).catch((e) => e);
    expect(err.message).toBe('La presentación puede tener hasta 180 letras.');
    expect(err.field).toBe('bio');
    await expect(createTeamMember(db, duena, { ...gaby, name: 'Valeria de Santiago Ruiz Pérez' })).rejects.toThrow('hasta 28 letras');
  });

  it('solo quien puede cambiar el equipo', async () => {
    const coach = await makeMember(db, { role: 'coach' });
    await expect(createTeamMember(db, coach, gaby)).rejects.toThrow('No tienes permiso');
  });

  it('edita, anota qué cambió y avisa si alguien más guardó antes', async () => {
    const duena = await makeMember(db);
    const { id } = await createTeamMember(db, duena, gaby);
    const r = await updateTeamMember(db, duena, id, { ...gaby, bio: 'Nueva bio.' }, { expectedVersion: 1 });
    expect(r.version).toBe(2);
    expect(await lastAudit()).toMatchObject({ action: 'equipo.editar', summary: 'Cambió la presentación de Gaby', fields: ['bio'] });
    await expect(updateTeamMember(db, duena, id, { ...gaby, kind: 'fundadora' }, { expectedVersion: 1 })).rejects.toBeInstanceOf(ConflictError);
    await updateTeamMember(db, duena, id, { ...gaby, kind: 'fundadora' }, { expectedVersion: 1, force: true });
    expect((await getTeamMember(db, storage, id))?.role).toBe('Co-Fundadora');
  });

  it('guardar lo mismo no cambia la versión ni la bitácora, aunque la pestaña sea vieja', async () => {
    const duena = await makeMember(db);
    const { id } = await createTeamMember(db, duena, gaby);
    await updateTeamMember(db, duena, id, { ...gaby, bio: 'Nueva bio.' }, { expectedVersion: 1 });
    const before = await auditCount();
    const r = await updateTeamMember(db, duena, id, { ...gaby, bio: '  Nueva bio. ' }, { expectedVersion: 1 });
    expect(r.version).toBe(2);
    // Devuelve lo guardado ya limpio, para que la pantalla muestre eso.
    expect(r.value.bio).toBe('Nueva bio.');
    expect(await auditCount()).toBe(before);
  });

  it('cambia la foto y la muestra con su dirección', async () => {
    const duena = await makeMember(db);
    const { id } = await createTeamMember(db, duena, gaby);
    const img = await sharp({ create: { width: 900, height: 1200, channels: 3, background: '#fff' } }).jpeg().toBuffer();
    const p = await storePhoto(db, storage, img, 'equipo', 'center', duena.id);
    await updateTeamMember(db, duena, id, { ...gaby, photoId: p.id }, { expectedVersion: 1 });
    const m = await getTeamMember(db, storage, id);
    expect(m?.photo?.small).toBe(`memoria://${p.id}-sm.webp`);
    expect(await lastAudit()).toMatchObject({ summary: 'Cambió la foto de Gaby' });
  });

  it('al cambiar el nombre anota el anterior y el nuevo', async () => {
    const duena = await makeMember(db);
    const { id } = await createTeamMember(db, duena, gaby);
    await updateTeamMember(db, duena, id, { ...gaby, name: 'Gabriela' }, { expectedVersion: 1 });
    expect(await lastAudit()).toMatchObject({ summary: 'Cambió el nombre de Gaby a Gabriela' });
    await updateTeamMember(db, duena, id, { ...gaby, name: 'Gabs', bio: 'Otra bio.', kind: 'fundadora' }, { expectedVersion: 2 });
    expect(await lastAudit()).toMatchObject({ summary: 'Cambió el nombre de Gabriela a Gabs y también la presentación y lo que es en LÜMA' });
    await updateTeamMember(db, duena, id, { ...gaby, name: 'Gabs', bio: 'Bio final.', kind: 'fundadora' }, { expectedVersion: 3 });
    expect(await lastAudit()).toMatchObject({ summary: 'Cambió la presentación de Gabs' });
  });

  it('la misma foto escrita en mayúsculas no cuenta como cambio', async () => {
    const duena = await makeMember(db);
    const img = await sharp({ create: { width: 900, height: 1200, channels: 3, background: '#fff' } }).jpeg().toBuffer();
    const p = await storePhoto(db, storage, img, 'equipo', 'center', duena.id);
    const { id } = await createTeamMember(db, duena, { ...gaby, photoId: p.id.toUpperCase() });
    expect((await getTeamMember(db, storage, id))?.photoId).toBe(p.id);
    const before = await auditCount();
    const r = await updateTeamMember(db, duena, id, { ...gaby, photoId: p.id.toUpperCase() }, { expectedVersion: 1 });
    expect(r.version).toBe(1);
    expect(await auditCount()).toBe(before);
  });

  it('rechaza una foto de la galería', async () => {
    const duena = await makeMember(db);
    const img = await sharp({ create: { width: 900, height: 1200, channels: 3, background: '#fff' } }).jpeg().toBuffer();
    const p = await storePhoto(db, storage, img, 'galeria_vertical', 'center', duena.id);
    const err = await createTeamMember(db, duena, { ...gaby, photoId: p.id }).catch((e) => e);
    expect(err.message).toBe('Esa foto no es para este espacio. Súbela de nuevo desde aquí.');
    expect(err.field).toBe('photoId');
    const { id } = await createTeamMember(db, duena, gaby);
    await expect(updateTeamMember(db, duena, id, { ...gaby, photoId: p.id }, { expectedVersion: 1 })).rejects.toThrow('no es para este espacio');
  });

  it('rechaza una foto que no existe', async () => {
    const duena = await makeMember(db);
    const { id } = await createTeamMember(db, duena, gaby);
    await expect(updateTeamMember(db, duena, id, { ...gaby, photoId: '00000000-0000-4000-8000-000000000000' }, { expectedVersion: 1 })).rejects.toThrow('Esa foto ya no está');
    await expect(createTeamMember(db, duena, { ...gaby, photoId: '00000000-0000-4000-8000-000000000000' })).rejects.toThrow('Esa foto ya no está');
  });

  it('un id raro no rompe la consulta', async () => {
    const duena = await makeMember(db);
    expect(await getTeamMember(db, storage, 'no-es-un-id')).toBeNull();
    await expect(updateTeamMember(db, duena, 'no-es-un-id', gaby, { expectedVersion: 1 })).rejects.toThrow('No encontramos');
    await expect(setTeamMemberVisible(db, duena, 'no-es-un-id', false)).rejects.toThrow('No encontramos');
    await expect(reorderTeam(db, duena, ['no-es-un-id'])).rejects.toThrow('La lista cambió');
  });

  it('oculta y vuelve a mostrar', async () => {
    const duena = await makeMember(db);
    const { id } = await createTeamMember(db, duena, gaby);
    await setTeamMemberVisible(db, duena, id, false);
    expect((await getTeamMember(db, storage, id))?.visible).toBe(false);
    expect(await lastAudit()).toMatchObject({ action: 'equipo.ocultar', summary: 'Ocultó a Gaby de la página', fields: ['visible'] });
    await setTeamMemberVisible(db, duena, id, true);
    expect(await lastAudit()).toMatchObject({ action: 'equipo.mostrar', summary: 'Volvió a mostrar a Gaby en la página' });
  });

  it('ocultar devuelve la versión nueva y con ella se puede guardar otro campo sin choque', async () => {
    const duena = await makeMember(db);
    const { id } = await createTeamMember(db, duena, gaby);
    const v0 = (await getTeamMember(db, storage, id))!.version;
    const hidden = await setTeamMemberVisible(db, duena, id, false, { expectedVersion: v0 });
    expect(hidden.version).toBe(v0 + 1);
    const shown = await setTeamMemberVisible(db, duena, id, true, { expectedVersion: hidden.version });
    const saved = await updateTeamMember(db, duena, id, { ...gaby, bio: 'Otra bio' }, { expectedVersion: shown.version });
    expect(saved.version).toBe(shown.version + 1);
    // Ya como se pide pero con una versión vieja: sigue siendo un choque.
    await expect(setTeamMemberVisible(db, duena, id, true, { expectedVersion: v0 })).rejects.toBeInstanceOf(ConflictError);
  });

  it('reordena con la lista completa', async () => {
    const duena = await makeMember(db);
    const a = await createTeamMember(db, duena, gaby);
    const b = await createTeamMember(db, duena, { ...gaby, name: 'Vero' });
    await reorderTeam(db, duena, [b.id, a.id]);
    expect((await listTeam(db, storage)).map((t) => t.name)).toEqual(['Vero', 'Gaby']);
    expect(await lastAudit()).toMatchObject({ action: 'equipo.ordenar', fields: ['order'] });
    await expect(reorderTeam(db, duena, [b.id])).rejects.toThrow('La lista cambió');
  });
});

describe('qué es en LÜMA', () => {
  it('el rol sale de lo que es: fundadora es Co-Fundadora', async () => {
    const duena = await makeMember(db);
    const { id } = await createTeamMember(db, duena, { ...gaby, kind: 'fundadora' });
    expect(await getTeamMember(db, storage, id)).toMatchObject({ kind: 'fundadora', role: 'Co-Fundadora' });
  });

  it('cambiar de instructora a fundadora cambia los dos y se anota una sola vez', async () => {
    const duena = await makeMember(db);
    const { id } = await createTeamMember(db, duena, gaby);
    await updateTeamMember(db, duena, id, { ...gaby, kind: 'fundadora' }, { expectedVersion: 1 });
    expect(await getTeamMember(db, storage, id)).toMatchObject({ kind: 'fundadora', role: 'Co-Fundadora' });
    expect(await lastAudit()).toMatchObject({ action: 'equipo.editar', summary: 'Cambió lo que es en LÜMA de Gaby' });
  });

  it('un rol que manda el navegador se ignora', async () => {
    const duena = await makeMember(db);
    const { id } = await createTeamMember(db, duena, { ...gaby, role: 'Otra' });
    expect((await getTeamMember(db, storage, id))?.role).toBe('Instructora');
    const r = await updateTeamMember(db, duena, id, { ...gaby, role: 'Otra' }, { expectedVersion: 1 });
    expect(r.version).toBe(1);
    expect((await getTeamMember(db, storage, id))?.role).toBe('Instructora');
  });

  it('un rol de antes que no va con lo que es se corrige al guardar', async () => {
    const duena = await makeMember(db);
    const { id } = await createTeamMember(db, duena, gaby);
    await db.update(teamMember).set({ role: 'Coach' }).where(eq(teamMember.id, id));
    await updateTeamMember(db, duena, id, { ...gaby, bio: 'Otra bio.' }, { expectedVersion: 1 });
    expect((await getTeamMember(db, storage, id))?.role).toBe('Instructora');
  });
});

describe('quitar del equipo', () => {
  async function fichaConCoach() {
    const duena = await makeMember(db);
    const coach = await makeMember(db, { name: 'Gaby', role: 'coach' });
    const a = await createTeamMember(db, duena, gaby);
    const b = await createTeamMember(db, duena, { ...gaby, name: 'Vero' });
    await db.update(teamMember).set({ userId: coach.id }).where(eq(teamMember.id, a.id));
    return { duena, coach, id: a.id, otra: b.id };
  }

  it('la saca de la lista y suelta su cuenta, sin borrarla', async () => {
    const { duena, id } = await fichaConCoach();
    const r = await removeTeamMember(db, duena, id, { expectedVersion: 1 });
    expect(r).toEqual({ id, name: 'Gaby' });
    expect((await listTeam(db, storage)).map((t) => t.name)).toEqual(['Vero']);
    expect(await getTeamMember(db, storage, id)).toBeNull();
    const [row] = await db.select().from(teamMember).where(eq(teamMember.id, id));
    expect(row.removedAt).not.toBeNull();
    expect(row.userId).toBeNull();
    expect(await lastAudit()).toMatchObject({ action: 'equipo.quitar', entity: 'equipo', entityId: id, summary: 'Quitó a Gaby del equipo' });
  });

  it('cierra su solicitud abierta y le avisa a la coach', async () => {
    const { duena, coach, id } = await fichaConCoach();
    await submitProfileChange(db, coach, { bio: 'Bio nueva.', certification: gaby.certification, photoId: null });
    await removeTeamMember(db, duena, id, { expectedVersion: 1 });
    const [req] = await db.select().from(profileChangeRequest).where(eq(profileChangeRequest.teamMemberId, id));
    expect(req.status).toBe('retirada');
    const avisos = await listNotifications(db, coach.id);
    expect(avisos.map((n) => n.message)).toContain('Tu solicitud de cambio se cerró porque tu ficha ya no está en el equipo.');
    const retiro = (await db.select().from(auditLog)).find((a) => a.action === 'perfil.retirar');
    expect(retiro?.summary).toBe('Se retiró la solicitud de cambio de Gaby porque se quitó su ficha del equipo');
  });

  it('con una versión vieja es un choque, y una quitada ya no se edita', async () => {
    const { duena, id } = await fichaConCoach();
    await updateTeamMember(db, duena, id, { ...gaby, bio: 'Otra.' }, { expectedVersion: 1 });
    await expect(removeTeamMember(db, duena, id, { expectedVersion: 1 })).rejects.toBeInstanceOf(ConflictError);
    await removeTeamMember(db, duena, id, { expectedVersion: 2 });
    await expect(removeTeamMember(db, duena, id, { expectedVersion: 3 })).rejects.toThrow('No encontramos');
    await expect(updateTeamMember(db, duena, id, { ...gaby, bio: 'Más.' }, { expectedVersion: 3 })).rejects.toThrow('No encontramos');
    await expect(setTeamMemberVisible(db, duena, id, false)).rejects.toThrow('No encontramos');
  });

  it('solo quien puede cambiar el equipo', async () => {
    const { coach, id } = await fichaConCoach();
    await expect(removeTeamMember(db, coach, id, { expectedVersion: 1 })).rejects.toThrow('No tienes permiso');
    await expect(restoreTeamMember(db, coach, id)).rejects.toThrow('No tienes permiso');
  });

  it('una quitada no cuenta al reordenar', async () => {
    const { duena, id, otra } = await fichaConCoach();
    const c = await createTeamMember(db, duena, { ...gaby, name: 'Ana' });
    await removeTeamMember(db, duena, id, { expectedVersion: 1 });
    await reorderTeam(db, duena, [c.id, otra], { expect: [otra, c.id] });
    expect((await listTeam(db, storage)).map((t) => t.name)).toEqual(['Ana', 'Vero']);
  });

  it('si se reordenó mientras estaba quitada, Deshacer le hace espacio sin repetir lugares', async () => {
    const { duena, id, otra } = await fichaConCoach();
    const c = await createTeamMember(db, duena, { ...gaby, name: 'Ana' });
    // Gaby 1, Vero 2, Ana 3. Se quita a Gaby y se reordena: Ana 1, Vero 2.
    await removeTeamMember(db, duena, id, { expectedVersion: 1 });
    await reorderTeam(db, duena, [c.id, otra]);
    await restoreTeamMember(db, duena, id);
    const team = await listTeam(db, storage);
    expect(team.map((t) => [t.name, t.sortOrder])).toEqual([['Gaby', 1], ['Ana', 2], ['Vero', 3]]);
  });

  it('Deshacer la devuelve en su orden, sin volver a ligar la cuenta', async () => {
    const { duena, id } = await fichaConCoach();
    await removeTeamMember(db, duena, id, { expectedVersion: 1 });
    const r = await restoreTeamMember(db, duena, id);
    expect(r.version).toBe(3);
    expect((await listTeam(db, storage)).map((t) => t.name)).toEqual(['Gaby', 'Vero']);
    expect((await getTeamMember(db, storage, id))?.userId).toBeNull();
    expect(await lastAudit()).toMatchObject({ action: 'equipo.devolver', summary: 'Devolvió a Gaby al equipo' });
    // Ya estaba de vuelta: no hace nada.
    expect((await restoreTeamMember(db, duena, id)).version).toBe(3);
  });
});
