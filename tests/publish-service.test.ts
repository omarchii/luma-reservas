import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { auditLog, profileChangeRequest, publication, teamMember } from '@/db/schema';
import { seedContent } from '@/lib/content/seed';
import { saveGallerySlot } from '@/lib/gallery/service';
import { syncCatalog } from '@/lib/permissions/service';
import { storePhoto } from '@/lib/photos/service';
import { memoryStorage } from '@/lib/photos/storage';
import { ALREADY_PUBLISHING, MISSING_ALT, NOTHING_TO_PUBLISH, PUBLISH_FAILED } from '@/lib/publish/messages';
import type { Publisher, RunCheck } from '@/lib/publish/providers';
import { CHECK_EVERY_MS, RUN_TIMEOUT_MS, finishPublication, getPublishView, refreshPublication, startPublication } from '@/lib/publish/service';
import type { SiteSnapshot } from '@/lib/publish/site';
import { getSetting, saveSetting } from '@/lib/settings/service';
import { approveProfileChange, submitProfileChange } from '@/lib/team/requests';
import { createTestDb, makeMember } from './helpers/db';

let db: Db;
const storage = memoryStorage();
beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
  await seedContent(db);
});

function fake() {
  let next: RunCheck = { state: 'running', runId: 'r1' };
  let failDispatch = false;
  const publisher: Publisher = {
    dispatch: vi.fn(async () => {
      if (failDispatch) throw new Error('sin red');
    }),
    check: vi.fn(async () => next),
  };
  return { publisher, finish: (r: RunCheck) => (next = r), failDispatch: () => (failDispatch = true) };
}

async function cambiarTelefono(actor: Awaited<ReturnType<typeof makeMember>>, telefono: string) {
  const rec = (await getSetting(db, 'contacto'))!;
  await saveSetting(db, actor, 'contacto', { ...rec.value, telefono }, { expectedVersion: rec.version });
}
const row = async (numero: number) => (await db.select().from(publication).where(eq(publication.numero, numero)))[0];

describe('publicar', () => {
  it('recién sembrado: al día, con la publicación de arranque', async () => {
    const duena = await makeMember(db);
    const v = await getPublishView(db, duena, storage);
    expect(v).toMatchObject({ canPublish: true, count: 0, changes: [], running: null, lastFailed: null, lastDone: { numero: 1, by: null } });
  });

  it('cuenta los cambios y dice quién y cuándo', async () => {
    const duena = await makeMember(db, { name: 'Valeria' });
    await cambiarTelefono(duena, '+52 998 407 8310');
    const v = await getPublishView(db, duena, storage);
    expect(v.count).toBe(1);
    expect(v.changes[0]).toMatchObject({ summary: 'Cambió el teléfono del estudio', who: 'Valeria', canRevert: true });
    expect(v.changes[0].when).toMatch(/^hoy, \d\d:\d\d$/);
  });

  it('quien no publica solo ve el número', async () => {
    const duena = await makeMember(db);
    const otra = await makeMember(db, { permissions: ['estudio.ver', 'estudio.editar'] });
    await cambiarTelefono(duena, '+52 998 407 8310');
    expect(await getPublishView(db, otra, storage)).toMatchObject({ canPublish: false, count: 1, changes: [] });
  });

  it('publica una copia congelada y la da por buena cuando GitHub termina', async () => {
    const duena = await makeMember(db);
    const f = fake();
    await cambiarTelefono(duena, '+52 998 407 8310');
    const { numero } = await startPublication(db, duena, f.publisher);
    expect(numero).toBe(2);
    expect(f.publisher.dispatch).toHaveBeenCalledWith(2);
    // Lo que se guarde mientras tanto no entra en esta publicación.
    await cambiarTelefono(duena, '+52 998 407 8399');
    expect(((await row(2)).snapshot as SiteSnapshot).estudio.contacto.telefono).toBe('+52 998 407 8310');
    expect((await getPublishView(db, duena, storage)).running).toEqual({ numero: 2 });

    f.finish({ state: 'done', ok: true, runId: 'r1', detail: 'ok' });
    await refreshPublication(db, f.publisher);
    expect(await row(2)).toMatchObject({ status: 'lista', runId: 'r1' });
    const v = await getPublishView(db, duena, storage);
    expect(v).toMatchObject({ running: null, lastDone: { numero: 2 }, count: 1 });
    expect(v.changes[0].after).toEqual({ type: 'text', text: '+52 998 407 8399' });
  });

  it('si la corrida falla, los cambios siguen sin publicar', async () => {
    const duena = await makeMember(db);
    const f = fake();
    await cambiarTelefono(duena, '+52 998 407 8310');
    await startPublication(db, duena, f.publisher);
    f.finish({ state: 'done', ok: false, detail: 'falló el build' });
    await refreshPublication(db, f.publisher);
    expect(await row(2)).toMatchObject({ status: 'fallo', errorDetail: 'falló el build' });
    expect(await getPublishView(db, duena, storage)).toMatchObject({ count: 1, running: null, lastFailed: { numero: 2 }, lastDone: { numero: 1 } });
  });

  it('si GitHub no acepta el aviso, falla al momento y no queda nada en curso', async () => {
    const duena = await makeMember(db);
    const f = fake();
    f.failDispatch();
    await cambiarTelefono(duena, '+52 998 407 8310');
    await expect(startPublication(db, duena, f.publisher)).rejects.toThrow(PUBLISH_FAILED);
    expect(await row(2)).toMatchObject({ status: 'fallo', errorDetail: 'sin red' });
    expect((await getPublishView(db, duena, storage)).running).toBeNull();
  });

  it('15 minutos sin terminar cuenta como falla', async () => {
    const duena = await makeMember(db);
    const f = fake();
    await cambiarTelefono(duena, '+52 998 407 8310');
    await startPublication(db, duena, f.publisher);
    f.finish({ state: 'not_found' });
    const started = (await row(2)).startedAt;
    await refreshPublication(db, f.publisher, new Date(started.getTime() + RUN_TIMEOUT_MS + 1000));
    expect((await row(2)).status).toBe('fallo');
  });

  it('no le pregunta a GitHub más de una vez cada pocos segundos', async () => {
    const duena = await makeMember(db);
    const f = fake();
    await cambiarTelefono(duena, '+52 998 407 8310');
    await startPublication(db, duena, f.publisher);
    const t = new Date();
    await refreshPublication(db, f.publisher, t);
    await refreshPublication(db, f.publisher, new Date(t.getTime() + 1000));
    expect(f.publisher.check).toHaveBeenCalledTimes(1);
    await refreshPublication(db, f.publisher, new Date(t.getTime() + CHECK_EVERY_MS + 1000));
    expect(f.publisher.check).toHaveBeenCalledTimes(2);
  });

  it('una sola a la vez, también si se piden dos al mismo tiempo', async () => {
    const duena = await makeMember(db);
    const f = fake();
    await cambiarTelefono(duena, '+52 998 407 8310');
    const results = await Promise.allSettled([startPublication(db, duena, f.publisher), startPublication(db, duena, f.publisher)]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    await expect(startPublication(db, duena, f.publisher)).rejects.toThrow(ALREADY_PUBLISHING);
  });

  it('revisa permiso, que haya cambios y que no falten descripciones', async () => {
    const duena = await makeMember(db);
    const coach = await makeMember(db, { role: 'coach' });
    const f = fake();
    await expect(startPublication(db, duena, f.publisher)).rejects.toThrow(NOTHING_TO_PUBLISH);
    await cambiarTelefono(duena, '+52 998 407 8310');
    await expect(startPublication(db, coach, f.publisher)).rejects.toThrow('No tienes permiso');
    const img = await sharp({ create: { width: 1600, height: 1600, channels: 3, background: '#eee' } }).jpeg().toBuffer();
    const p = await storePhoto(db, storage, img, 'galeria_cuadrada', 'center', null);
    await saveGallerySlot(db, duena, 2, { photoId: p.id, alt: '' }, { expectedVersion: null });
    await expect(startPublication(db, duena, f.publisher)).rejects.toThrow(MISSING_ALT);
    expect((await getPublishView(db, duena, storage)).missingAlt).toEqual([2]);
  });

  it('una solicitud aprobada no sale en la copia hasta que se publica', async () => {
    const duena = await makeMember(db);
    const coach = await makeMember(db, { role: 'coach' });
    const [gaby] = await db.select().from(teamMember).where(eq(teamMember.name, 'Gaby'));
    await db.update(teamMember).set({ userId: coach.id }).where(eq(teamMember.id, gaby.id));
    await submitProfileChange(db, coach, { bio: 'Bio aprobada.', certification: gaby.certification, photoId: null });
    const [req] = await db.select().from(profileChangeRequest);
    const [fresh] = await db.select().from(teamMember).where(eq(teamMember.id, gaby.id));
    await approveProfileChange(db, duena, req.id, {}, { seenUpdatedAt: req.updatedAt.toISOString(), seenMemberVersion: fresh.version });
    expect(((await row(1)).snapshot as SiteSnapshot).equipo.find((m) => m.id === gaby.id)!.bio).not.toBe('Bio aprobada.');
    const v = await getPublishView(db, duena, storage);
    expect(v.changes.map((c) => c.summary)).toEqual(['Cambió la bio de Gaby']);
  });
});

describe('publicar: casos de carrera y fallas', () => {
  it('dos consultas al mismo tiempo le preguntan a GitHub una sola vez', async () => {
    const duena = await makeMember(db);
    const f = fake();
    await cambiarTelefono(duena, '+52 998 407 8310');
    await startPublication(db, duena, f.publisher);
    const t = new Date();
    await Promise.all([refreshPublication(db, f.publisher, t), refreshPublication(db, f.publisher, t)]);
    expect(f.publisher.check).toHaveBeenCalledTimes(1);
  });

  it('dos terminaciones de la misma publicación dejan una sola entrada en la bitácora', async () => {
    const duena = await makeMember(db);
    const f = fake();
    await cambiarTelefono(duena, '+52 998 407 8310');
    await startPublication(db, duena, f.publisher);
    await Promise.all([finishPublication(db, 2, true, 'ok'), finishPublication(db, 2, true, 'ok')]);
    const entries = await db.select().from(auditLog).where(eq(auditLog.action, 'web.publicada'));
    expect(entries).toHaveLength(1);
    expect((await row(2)).status).toBe('lista');
  });

  it('si no se puede preguntar a GitHub, sigue publicando dentro del plazo y falla fuera de él', async () => {
    const duena = await makeMember(db);
    const f = fake();
    await cambiarTelefono(duena, '+52 998 407 8310');
    await startPublication(db, duena, f.publisher);
    vi.mocked(f.publisher.check).mockRejectedValue(new Error('sin red'));
    const started = (await row(2)).startedAt;
    await refreshPublication(db, f.publisher, new Date(started.getTime() + 60_000));
    expect((await row(2)).status).toBe('publicando');
    await refreshPublication(db, f.publisher, new Date(started.getTime() + RUN_TIMEOUT_MS + 1000));
    expect((await row(2)).status).toBe('fallo');
  });

  it('guarda el número de corrida aunque todavía no termine', async () => {
    const duena = await makeMember(db);
    const f = fake();
    await cambiarTelefono(duena, '+52 998 407 8310');
    await startPublication(db, duena, f.publisher);
    f.finish({ state: 'running', runId: 'r9' });
    await refreshPublication(db, f.publisher);
    expect(await row(2)).toMatchObject({ status: 'publicando', runId: 'r9' });
  });

  it('la vista nunca muestra el detalle del error', async () => {
    const duena = await makeMember(db);
    const f = fake();
    await cambiarTelefono(duena, '+52 998 407 8310');
    await startPublication(db, duena, f.publisher);
    f.finish({ state: 'done', ok: false, detail: 'detalle-secreto-del-build' });
    await refreshPublication(db, f.publisher);
    expect((await row(2)).errorDetail).toBe('detalle-secreto-del-build');
    expect(JSON.stringify(await getPublishView(db, duena, storage))).not.toContain('detalle-secreto-del-build');
  });

  it('una publicación trabada de hace 16 minutos no impide publicar', async () => {
    const duena = await makeMember(db);
    const f = fake();
    await cambiarTelefono(duena, '+52 998 407 8310');
    const now = new Date();
    await db.insert(publication).values({ status: 'publicando', snapshot: {}, requestedBy: duena.id, startedAt: new Date(now.getTime() - 16 * 60_000) });
    const { numero } = await startPublication(db, duena, f.publisher, now);
    expect(numero).toBe(3);
    expect((await row(2)).status).toBe('fallo');
    expect((await row(3)).status).toBe('publicando');
  });

  it('si no se puede anotar la falla del aviso, igual responde que no se pudo publicar', async () => {
    const duena = await makeMember(db);
    const f = fake();
    f.failDispatch();
    await cambiarTelefono(duena, '+52 998 407 8310');
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const realUpdate = db.update.bind(db);
    const upd = vi.spyOn(db, 'update').mockImplementation(((t: typeof publication) => {
      if (t === publication) throw new Error('base caída');
      return realUpdate(t);
    }) as typeof db.update);
    await expect(startPublication(db, duena, f.publisher)).rejects.toThrow(PUBLISH_FAILED);
    upd.mockRestore();
    expect(spy.mock.calls.some((c) => String(c[0]).includes('no se pudo anotar'))).toBe(true);
    spy.mockRestore();
  });
});
