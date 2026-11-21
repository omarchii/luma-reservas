import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { auditLog, photo, teamMember, user } from '@/db/schema';
import { getMyPhotos, personPhotoKey, removeMyPhoto, setMyPhoto } from '@/lib/accounts/photo';
import { getMember, listMembers } from '@/lib/accounts/service';
import { listRecentAudit, logAudit } from '@/lib/audit';
import { cleanupPhotos } from '@/lib/maintenance/cleanup';
import { loadMember, type Member } from '@/lib/member';
import { listNotifications, notifyUsers } from '@/lib/notifications/service';
import { syncCatalog, type Actor } from '@/lib/permissions/service';
import { storePhoto, uploadPhoto } from '@/lib/photos/service';
import { memoryStorage } from '@/lib/photos/storage';
import { VIEW_AS_BLOCKED, type PanelSession } from '@/lib/view-as';
import { createTestDb, makeMember } from './helpers/db';

// Las acciones de Mi cuenta leen la sesión de Next: aquí se reemplaza por una de prueba.
const state = vi.hoisted(() => ({ session: null as (PanelSession & { sessionId: string }) | null }));
vi.mock('@/lib/session', () => ({
  requirePanelSession: async () => state.session,
  getPanelSession: async () => state.session,
  requireMember: async () => state.session && (state.session.viewed ?? state.session.real),
}));
vi.mock('next/cache', () => ({ revalidatePath: () => {} }));

const { removeMyPhotoAction, setMyPhotoAction } = await import('@/app/panel/cuenta/actions');

let db: Db;
let storage: ReturnType<typeof memoryStorage>;
beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
  storage = memoryStorage();
  const g = globalThis as unknown as { __lumaDb?: Db; __lumaPhotos?: unknown };
  g.__lumaDb = db;
  g.__lumaPhotos = storage;
  state.session = null;
});

const square = () => sharp({ create: { width: 800, height: 800, channels: 3, background: '#b2665a' } }).jpeg().toBuffer();

/** Sube una foto de cuenta como lo hace Mi cuenta (por /api/fotos). */
async function upload(actor: Actor) {
  return uploadPhoto(db, actor, storage, { data: await square(), purpose: 'cuenta', crop: 'center' });
}

const photoIdOf = async (id: string) => (await db.select({ photoId: user.photoId }).from(user).where(eq(user.id, id)))[0].photoId;
const photoRow = async (id: string) => (await db.select().from(photo).where(eq(photo.id, id)))[0];
const keyOf = async (id: string) => (await photoRow(id)).smallKey;

async function linkTeamPhoto(userId: string, name = 'Gaby') {
  const p = await storePhoto(db, storage, await sharp({ create: { width: 900, height: 1200, channels: 3, background: '#2c2c2c' } }).jpeg().toBuffer(), 'equipo', 'center', null);
  await db.insert(teamMember).values({ name, role: 'Instructora', kind: 'instructora', sortOrder: 1, userId, photoId: p.id });
  return p.id;
}

describe('subir una foto de cuenta', () => {
  it('cualquier cuenta activa la sube, sin permisos, cuadrada y sin guardar la original', async () => {
    const recepcion = await makeMember(db, { role: 'recepcion', permissions: [] });
    const r = await upload(recepcion);
    const row = await photoRow(r.id);
    expect(row).toMatchObject({ purpose: 'cuenta', originalKey: null, createdBy: recepcion.id });
    expect(row.width).toBe(row.height);
    expect(r.original).toBeNull();
  });

  it('los otros usos siguen pidiendo su permiso', async () => {
    const recepcion = await makeMember(db, { role: 'recepcion', permissions: [] });
    await expect(uploadPhoto(db, recepcion, storage, { data: await square(), purpose: 'galeria_cuadrada', crop: 'center' })).rejects.toThrow('No tienes permiso');
    await expect(uploadPhoto(db, recepcion, storage, { data: await square(), purpose: 'equipo', crop: 'center' })).rejects.toThrow('No tienes permiso');
  });
});

describe('setMyPhoto y removeMyPhoto', () => {
  it('pone la foto en la cuenta propia y lo anota', async () => {
    const me = await makeMember(db, { name: 'Ximena' });
    const p = await upload(me);
    expect(await setMyPhoto(db, me, storage, { photoId: p.id })).toEqual({ url: p.url });
    expect(await photoIdOf(me.id)).toBe(p.id);
    const rows = await db.select().from(auditLog).where(eq(auditLog.actorId, me.id));
    expect(rows.map((r) => [r.entity, r.entityId, r.summary])).toEqual([['user', me.id, 'Cambió su foto']]);
  });

  it('en "Lo último que pasó" sale la foto de quien lo hizo: la de cuenta, la de su ficha o ninguna', async () => {
    const me = await makeMember(db, { name: 'Ximena' });
    const coach = await makeMember(db, { name: 'Gaby' });
    const p = await upload(me);
    await setMyPhoto(db, me, storage, { photoId: p.id });
    const teamPhoto = await linkTeamPhoto(coach.id);
    await logAudit(db, { actorId: coach.id, action: 'x', entity: 'equipo', summary: 'Cambió su bio' });
    await logAudit(db, { actorId: null, action: 'x', entity: 'publicacion', summary: 'La página quedó publicada' });
    const rows = await listRecentAudit(db, 10);
    const by = (summary: string) => rows.find((r) => r.summary === summary)?.actorPhotoKey;
    expect(by('Cambió su foto')).toBe(p.url.split('/').pop());
    expect(by('Cambió su bio')).toBe(await keyOf(teamPhoto));
    expect(by('La página quedó publicada')).toBeNull();
  });

  it('al reemplazarla, la vieja se borra del almacén y de la tabla', async () => {
    const me = await makeMember(db);
    const vieja = await upload(me);
    await setMyPhoto(db, me, storage, { photoId: vieja.id });
    const viejaRow = await photoRow(vieja.id);
    const nueva = await upload(me);
    await setMyPhoto(db, me, storage, { photoId: nueva.id });
    expect(await photoIdOf(me.id)).toBe(nueva.id);
    expect(await photoRow(vieja.id)).toBeUndefined();
    expect(storage.files.has(viejaRow.smallKey)).toBe(false);
    expect(storage.files.has(viejaRow.largeKey)).toBe(false);
    expect(await photoRow(nueva.id)).toBeDefined();
  });

  it('quitarla la borra y lo anota; sin foto no anota nada', async () => {
    const me = await makeMember(db);
    const p = await upload(me);
    await setMyPhoto(db, me, storage, { photoId: p.id });
    const row = await photoRow(p.id);
    await removeMyPhoto(db, me, storage);
    expect(await photoIdOf(me.id)).toBeNull();
    expect(await photoRow(p.id)).toBeUndefined();
    expect(storage.files.has(row.smallKey)).toBe(false);
    await removeMyPhoto(db, me, storage);
    const rows = await db.select({ summary: auditLog.summary }).from(auditLog).where(eq(auditLog.actorId, me.id));
    expect(rows.map((r) => r.summary).sort()).toEqual(['Cambió su foto', 'Quitó su foto']);
  });

  it('no acepta una foto que subió otra persona ni una de otro uso', async () => {
    const a = await makeMember(db, { name: 'Ximena' });
    const b = await makeMember(db, { name: 'Gaby' });
    const deA = await upload(a);
    await expect(setMyPhoto(db, b, storage, { photoId: deA.id })).rejects.toThrow();
    const deEquipo = await storePhoto(db, storage, await square(), 'galeria_cuadrada', 'center', b.id);
    await expect(setMyPhoto(db, b, storage, { photoId: deEquipo.id })).rejects.toThrow();
    await expect(setMyPhoto(db, b, storage, { photoId: 'no-es-uuid' })).rejects.toThrow();
    expect(await photoIdOf(b.id)).toBeNull();
  });

  it('solo cambia la cuenta propia: quitar la suya no toca la de otra persona', async () => {
    const a = await makeMember(db);
    const b = await makeMember(db);
    const pa = await upload(a);
    await setMyPhoto(db, a, storage, { photoId: pa.id });
    await removeMyPhoto(db, b, storage);
    expect(await photoIdOf(a.id)).toBe(pa.id);
    const pb = await upload(b);
    await setMyPhoto(db, b, storage, { photoId: pb.id });
    expect(await photoIdOf(a.id)).toBe(pa.id);
  });

  it('la limpieza no borra una foto de cuenta en uso', async () => {
    const me = await makeMember(db);
    const p = await upload(me);
    await setMyPhoto(db, me, storage, { photoId: p.id });
    await cleanupPhotos(db, storage, new Date(Date.now() + 3 * 24 * 60 * 60_000));
    expect(await photoRow(p.id)).toBeDefined();
  });
});

describe('qué foto se ve: la de cuenta, si no la de la ficha, si no ninguna', () => {
  it('listMembers y getMember', async () => {
    const coach = await makeMember(db, { name: 'Gaby', role: 'coach' });
    const recepcion = await makeMember(db, { name: 'Vero', role: 'recepcion' });
    const teamPhoto = await linkTeamPhoto(coach.id);

    const photoKeys = async () => new Map((await listMembers(db)).map((m) => [m.id, m.photoKey]));
    expect((await photoKeys()).get(coach.id)).toBe(await keyOf(teamPhoto));
    expect((await photoKeys()).get(recepcion.id)).toBeNull();
    expect((await getMember(db, coach.id))?.photoKey).toBe(await keyOf(teamPhoto));
    expect((await getMember(db, recepcion.id))?.photoKey).toBeNull();

    const own = await upload(coach);
    await setMyPhoto(db, coach, storage, { photoId: own.id });
    const ownR = await upload(recepcion);
    await setMyPhoto(db, recepcion, storage, { photoId: ownR.id });
    expect((await photoKeys()).get(coach.id)).toBe(await keyOf(own.id));
    expect((await photoKeys()).get(recepcion.id)).toBe(await keyOf(ownR.id));
    expect((await getMember(db, coach.id))?.photoKey).toBe(await keyOf(own.id));

    await removeMyPhoto(db, coach, storage);
    expect((await getMember(db, coach.id))?.photoKey).toBe(await keyOf(teamPhoto));
  });

  it('en los avisos, la foto de quien lo originó sigue la misma regla; Soporte sigue sin autor', async () => {
    const a = await makeMember(db);
    const coach = await makeMember(db, { name: 'Gaby', role: 'coach' });
    const s = await makeMember(db, { support: true });
    const teamPhoto = await linkTeamPhoto(coach.id);
    const sp = await upload(s);
    await setMyPhoto(db, s, storage, { photoId: sp.id });
    await notifyUsers(db, [a.id], { message: 'de Gaby', href: '/panel', actorId: coach.id });
    await notifyUsers(db, [a.id], { message: 'de Soporte', href: '/panel', actorId: s.id });
    const actorOf = async (m: string) => (await listNotifications(db, a.id, 10)).find((n) => n.message === m)!.actor;
    expect(await actorOf('de Gaby')).toEqual({ name: 'Gaby', photoKey: await keyOf(teamPhoto) });
    expect(await actorOf('de Soporte')).toBeNull();

    const own = await upload(coach);
    await setMyPhoto(db, coach, storage, { photoId: own.id });
    expect(await actorOf('de Gaby')).toEqual({ name: 'Gaby', photoKey: await keyOf(own.id) });
  });

  it('personPhotoKey con el id como valor (menú y "te pidió un ajuste")', async () => {
    const coach = await makeMember(db, { role: 'coach' });
    const keyFor = async () => (await db.select({ k: personPhotoKey(coach.id) }).from(user).where(eq(user.id, coach.id)))[0].k;
    expect(await keyFor()).toBeNull();
    const teamPhoto = await linkTeamPhoto(coach.id);
    expect(await keyFor()).toBe(await keyOf(teamPhoto));
    const own = await upload(coach);
    await setMyPhoto(db, coach, storage, { photoId: own.id });
    expect(await keyFor()).toBe(await keyOf(own.id));
  });

  it('getMyPhotos da la de cuenta y la de la ficha por separado', async () => {
    const coach = await makeMember(db, { role: 'coach' });
    expect(await getMyPhotos(db, storage, coach.id)).toEqual({ own: null, team: null });
    const teamPhoto = await linkTeamPhoto(coach.id);
    const team = storage.url(await keyOf(teamPhoto));
    expect(await getMyPhotos(db, storage, coach.id)).toEqual({ own: null, team });
    const own = await upload(coach);
    await setMyPhoto(db, coach, storage, { photoId: own.id });
    expect(await getMyPhotos(db, storage, coach.id)).toEqual({ own: own.url, team });
  });
});

describe('acciones de Mi cuenta', () => {
  async function load(opts: Parameters<typeof makeMember>[1] = {}): Promise<Member> {
    return (await loadMember(db, (await makeMember(db, opts)).id))!;
  }

  it('en "Ver como" no se pone ni se quita la foto de nadie', async () => {
    const duena = await load({ name: 'Ximena' });
    const coach = await load({ name: 'Gaby', role: 'coach' });
    const p = await upload(coach);
    await setMyPhoto(db, coach, storage, { photoId: p.id });
    const otra = await upload(duena);
    state.session = { real: duena, viewed: coach, sessionId: 's' };
    expect(await setMyPhotoAction(otra.id)).toMatchObject({ ok: false, message: VIEW_AS_BLOCKED });
    expect(await removeMyPhotoAction()).toMatchObject({ ok: false, message: VIEW_AS_BLOCKED });
    expect(await photoIdOf(coach.id)).toBe(p.id);
    expect(await photoIdOf(duena.id)).toBeNull();
  });

  it('con su propia sesión sí', async () => {
    const me = await load({ name: 'Ximena' });
    const p = await upload(me);
    state.session = { real: me, viewed: null, sessionId: 's' };
    expect(await setMyPhotoAction(p.id)).toEqual({ ok: true, data: { url: p.url } });
    expect(await removeMyPhotoAction()).toEqual({ ok: true, data: undefined });
    expect(await photoIdOf(me.id)).toBeNull();
  });
});
