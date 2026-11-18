import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { auditLog, publication, teamMember } from '@/db/schema';
import { seedContent } from '@/lib/content/seed';
import { ConflictError } from '@/lib/errors';
import { CHANGE_GONE, NOT_REVERTIBLE, WAIT_PUBLISHING } from '@/lib/publish/messages';
import { listGallery, saveGallerySlot } from '@/lib/gallery/service';
import { syncCatalog } from '@/lib/permissions/service';
import { storePhoto } from '@/lib/photos/service';
import { memoryStorage } from '@/lib/photos/storage';
import { applyUndo, orderLike, revertChange } from '@/lib/publish/revert';
import { lastDone, pendingChanges } from '@/lib/publish/service';
import { refreshStartupPublication } from '@/lib/publish/startup';
import { getSetting, saveSetting } from '@/lib/settings/service';
import { createTeamMember, getTeamMember, listTeam, reorderTeam, setTeamMemberVisible, updateTeamMember } from '@/lib/team/service';
import { createTestDb, makeMember } from './helpers/db';

// Para simular que otra persona guarda justo entre la revisión de la huella y la escritura:
// si `beforeRead` está puesto, corre una vez antes de la siguiente lectura de un ajuste.
const hook = vi.hoisted(() => ({ beforeRead: null as null | (() => Promise<void>) }));
vi.mock('@/lib/settings/service', async (orig) => {
  const real = await orig<typeof import('@/lib/settings/service')>();
  return {
    ...real,
    getSetting: async (...args: Parameters<typeof real.getSetting>) => {
      const run = hook.beforeRead;
      hook.beforeRead = null;
      if (run) await run();
      return real.getSetting(...args);
    },
  };
});

let db: Db;
const storage = memoryStorage();
beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
  await seedContent(db);
});

const changes = async () => (await pendingChanges(db)).changes;
async function one(id: string) {
  const c = (await changes()).find((x) => x.id === id);
  expect(c, id).toBeDefined();
  return c!;
}
async function telefono(actor: Awaited<ReturnType<typeof makeMember>>, v: string) {
  const rec = (await getSetting(db, 'contacto'))!;
  await saveSetting(db, actor, 'contacto', { ...rec.value, telefono: v }, { expectedVersion: rec.version });
}
const idOf = async (name: string) => (await db.select().from(teamMember).where(eq(teamMember.name, name)))[0].id;

describe('regresar y deshacer', () => {
  it('un dato del estudio vuelve a lo publicado y Deshacer lo devuelve', async () => {
    const duena = await makeMember(db);
    await telefono(duena, '+52 998 407 8310');
    const c = await one('estudio:contacto.telefono');
    const r = await revertChange(db, duena, storage, c.id, c.fingerprint);
    expect(r.message).toBe('El teléfono quedó como está en tu página.');
    expect((await getSetting(db, 'contacto'))!.value.telefono).toBe('+52 998 407 8307');
    expect(await changes()).toEqual([]);
    await applyUndo(db, duena, storage, r.undo);
    expect((await getSetting(db, 'contacto'))!.value.telefono).toBe('+52 998 407 8310');
  });

  it('si lo que vio ya cambió, no toca nada', async () => {
    const duena = await makeMember(db);
    await telefono(duena, '+52 998 407 8310');
    const c = await one('estudio:contacto.telefono');
    await telefono(duena, '+52 998 407 8311');
    await expect(revertChange(db, duena, storage, c.id, c.fingerprint)).rejects.toBeInstanceOf(ConflictError);
    expect((await getSetting(db, 'contacto'))!.value.telefono).toBe('+52 998 407 8311');
  });

  it('la foto y la bio de una persona son independientes', async () => {
    const duena = await makeMember(db);
    const img = await sharp({ create: { width: 1200, height: 1600, channels: 3, background: '#fff' } }).jpeg().toBuffer();
    const p = await storePhoto(db, storage, img, 'equipo', 'center', null);
    const id = await idOf('Gaby');
    const m = (await getTeamMember(db, storage, id))!;
    await updateTeamMember(db, duena, id, { name: m.name, role: m.role, certification: m.certification, bio: 'Bio nueva.', kind: m.kind, photoId: p.id }, { expectedVersion: m.version });
    const foto = await one(`equipo:${id}:photo`);
    const r = await revertChange(db, duena, storage, foto.id, foto.fingerprint);
    expect((await getTeamMember(db, storage, id))!.photoId).toBeNull();
    expect((await changes()).map((c) => c.id)).toEqual([`equipo:${id}:bio`]);
    await applyUndo(db, duena, storage, r.undo);
    expect((await getTeamMember(db, storage, id))!.photoId).toBe(p.id);
  });

  it('persona nueva: se quita de la página; persona oculta: vuelve a salir', async () => {
    const duena = await makeMember(db);
    const { id: nueva } = await createTeamMember(db, duena, { name: 'Sofía', role: 'Instructora', certification: '', bio: '', kind: 'instructora', photoId: null });
    const vero = await idOf('Vero');
    await setTeamMemberVisible(db, duena, vero, false);
    const sofia = await one(`equipo:${nueva}:visible`);
    expect(sofia.revertLabel).toBe('Quitar de la página');
    await revertChange(db, duena, storage, sofia.id, sofia.fingerprint);
    expect((await getTeamMember(db, storage, nueva))!.visible).toBe(false);
    const oculta = await one(`equipo:${vero}:visible`);
    const r = await revertChange(db, duena, storage, oculta.id, oculta.fingerprint);
    expect((await getTeamMember(db, storage, vero))!.visible).toBe(true);
    await applyUndo(db, duena, storage, r.undo);
    expect((await getTeamMember(db, storage, vero))!.visible).toBe(false);
  });

  it('el orden vuelve al publicado', async () => {
    const duena = await makeMember(db);
    const ids = (await listTeam(db, storage)).map((m) => m.id);
    await reorderTeam(db, duena, [...ids].reverse());
    const c = await one('equipo:orden');
    const r = await revertChange(db, duena, storage, c.id, c.fingerprint);
    expect((await listTeam(db, storage)).map((m) => m.id)).toEqual(ids);
    await applyUndo(db, duena, storage, r.undo);
    expect((await listTeam(db, storage)).map((m) => m.id)).toEqual([...ids].reverse());
  });

  it('orderLike: las de la copia vuelven a su orden y las demás no se mueven', () => {
    expect(orderLike(['c', 'n', 'b', 'a'], ['a', 'b', 'c'])).toEqual(['a', 'n', 'b', 'c']);
  });

  it('la foto de la galería vuelve a la publicada', async () => {
    const duena = await makeMember(db);
    const img = await sharp({ create: { width: 1600, height: 1600, channels: 3, background: '#ccc' } }).jpeg().toBuffer();
    const vieja = await storePhoto(db, storage, img, 'galeria_cuadrada', 'center', null);
    await saveGallerySlot(db, duena, 2, { photoId: vieja.id, alt: 'Alumnas' }, { expectedVersion: null });
    await refreshStartupPublication(db);
    const nueva = await storePhoto(db, storage, img, 'galeria_cuadrada', 'center', null);
    await saveGallerySlot(db, duena, 2, { photoId: nueva.id, alt: 'Alumnas' }, { expectedVersion: 1 });
    const c = await one('galeria:2:photo');
    const r = await revertChange(db, duena, storage, c.id, c.fingerprint);
    expect(await changes()).toEqual([]);
    expect((await listGallery(db, storage)).find((s) => s.slot === 2)!.photoId).toBe(vieja.id);
    await applyUndo(db, duena, storage, r.undo);
    expect((await listGallery(db, storage)).find((s) => s.slot === 2)!.photoId).toBe(nueva.id);
  });

  it('pide el permiso de esa parte además del de publicar', async () => {
    const duena = await makeMember(db);
    const soloPublica = await makeMember(db, { permissions: ['web.publicar'] });
    await telefono(duena, '+52 998 407 8310');
    const c = await one('estudio:contacto.telefono');
    await expect(revertChange(db, soloPublica, storage, c.id, c.fingerprint)).rejects.toThrow('No tienes permiso');
    await expect(applyUndo(db, soloPublica, storage, { kind: 'setting', key: 'contacto', field: 'telefono', value: 'x', expect: 'y' })).rejects.toThrow('No tienes permiso');
  });

  it('Deshacer revisa lo que manda el navegador', async () => {
    const duena = await makeMember(db);
    await expect(applyUndo(db, duena, storage, { kind: 'otra' })).rejects.toThrow('Revisa los datos.');
    await expect(applyUndo(db, duena, storage, { kind: 'setting', key: 'contacto', field: 'inventado', value: 'x', expect: 'y' })).rejects.toThrow('Revisa los datos.');
    // Sin lo que puso el Regresar no se puede saber si alguien lo cambió después.
    await expect(applyUndo(db, duena, storage, { kind: 'setting', key: 'contacto', field: 'telefono', value: 'x' })).rejects.toThrow('Revisa los datos.');
  });

  it('si otra persona guarda entre la revisión y la escritura, no se pisa', async () => {
    const duena = await makeMember(db);
    const otra = await makeMember(db);
    await telefono(duena, '+52 998 407 8310');
    const c = await one('estudio:contacto.telefono');
    hook.beforeRead = () => telefono(otra, '+52 998 407 8311');
    await expect(revertChange(db, duena, storage, c.id, c.fingerprint)).rejects.toThrow(CHANGE_GONE);
    expect((await getSetting(db, 'contacto'))!.value.telefono).toBe('+52 998 407 8311');
  });

  it('Deshacer no pisa lo que otra persona guardó después de regresar', async () => {
    const duena = await makeMember(db);
    const otra = await makeMember(db);
    await telefono(duena, '+52 998 407 8310');
    const c = await one('estudio:contacto.telefono');
    const r = await revertChange(db, duena, storage, c.id, c.fingerprint);
    await telefono(otra, '+52 998 407 8399');
    await expect(applyUndo(db, duena, storage, r.undo)).rejects.toThrow(CHANGE_GONE);
    expect((await getSetting(db, 'contacto'))!.value.telefono).toBe('+52 998 407 8399');
  });

  it('Deshacer del orden no pisa un orden nuevo de otra persona', async () => {
    const duena = await makeMember(db);
    const ids = (await listTeam(db, storage)).map((m) => m.id);
    await reorderTeam(db, duena, [...ids].reverse());
    const c = await one('equipo:orden');
    const r = await revertChange(db, duena, storage, c.id, c.fingerprint);
    const otro = [ids[1], ids[0], ...ids.slice(2)];
    await reorderTeam(db, duena, otro);
    await expect(applyUndo(db, duena, storage, r.undo)).rejects.toThrow(CHANGE_GONE);
    expect((await listTeam(db, storage)).map((m) => m.id)).toEqual(otro);
  });

  it('Deshacer con una persona que no existe o una foto de otro espacio se rechaza', async () => {
    const duena = await makeMember(db);
    const id = await idOf('Gaby');
    await expect(
      applyUndo(db, duena, storage, { kind: 'member', id: '00000000-0000-4000-8000-000000000000', field: 'bio', value: 'x', expect: '' }),
    ).rejects.toThrow(CHANGE_GONE);
    const img = await sharp({ create: { width: 1600, height: 1600, channels: 3, background: '#ccc' } }).jpeg().toBuffer();
    const deGaleria = await storePhoto(db, storage, img, 'galeria_cuadrada', 'center', null);
    const antes = (await getTeamMember(db, storage, id))!.photoId;
    await expect(applyUndo(db, duena, storage, { kind: 'member', id, field: 'photo', value: deGaleria.id, expect: antes })).rejects.toThrow(
      'Esa foto no es para este espacio',
    );
    expect((await getTeamMember(db, storage, id))!.photoId).toBe(antes);
  });

  it('regresar queda en la bitácora', async () => {
    const duena = await makeMember(db);
    await telefono(duena, '+52 998 407 8310');
    const c = await one('estudio:contacto.telefono');
    await revertChange(db, duena, storage, c.id, c.fingerprint);
    const rows = await db.select().from(auditLog).where(eq(auditLog.action, 'publicar.regresar'));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ actorId: duena.id, entity: 'estudio', entityId: 'contacto' });
    expect(rows[0].summary).toMatch(/^Regresó a como está en la página: cambió /);
  });

  it('mientras se publica, regresar y Deshacer esperan', async () => {
    const duena = await makeMember(db);
    await telefono(duena, '+52 998 407 8310');
    const c = await one('estudio:contacto.telefono');
    const r = await revertChange(db, duena, storage, c.id, c.fingerprint);
    await telefono(duena, '+52 998 407 8311');
    const c2 = await one('estudio:contacto.telefono');
    const done = (await lastDone(db))!;
    await db.insert(publication).values({ status: 'publicando', snapshot: done.snapshot, requestedBy: duena.id });
    await expect(revertChange(db, duena, storage, c2.id, c2.fingerprint)).rejects.toThrow(WAIT_PUBLISHING);
    await expect(applyUndo(db, duena, storage, r.undo)).rejects.toThrow(WAIT_PUBLISHING);
    expect((await getSetting(db, 'contacto'))!.value.telefono).toBe('+52 998 407 8311');
  });

  it('si la copia publicada no tiene ese dato, no se puede regresar', async () => {
    const duena = await makeMember(db);
    const [done] = await db.select().from(publication).where(eq(publication.status, 'lista'));
    const snap = structuredClone(done.snapshot) as { estudio: { contacto: Record<string, unknown> } };
    delete snap.estudio.contacto.telefono;
    await db.update(publication).set({ snapshot: snap }).where(eq(publication.numero, done.numero));
    const c = await one('estudio:contacto.telefono');
    await expect(revertChange(db, duena, storage, c.id, c.fingerprint)).rejects.toThrow(NOT_REVERTIBLE);
    expect((await getSetting(db, 'contacto'))!.value.telefono).toBe('+52 998 407 8307');
  });
});
