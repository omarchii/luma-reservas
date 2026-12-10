import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadProfileData } from '@/app/panel/mi-perfil/profile-data';
import type { Db } from '@/db';
import { auditLog, profileChangeRequest, publication, setting, teamMember } from '@/db/schema';
import { seedContent } from '@/lib/content/seed';
import { saveGallerySlot } from '@/lib/gallery/service';
import { syncCatalog } from '@/lib/permissions/service';
import { storePhoto } from '@/lib/photos/service';
import { memoryStorage } from '@/lib/photos/storage';
import { ALREADY_PUBLISHING, NOTHING_TO_PUBLISH, PUBLISH_FAILED } from '@/lib/publish/messages';
import { DispatchUncertainError, type Publisher, type RunCheck } from '@/lib/publish/providers';
import { CHECK_EVERY_MS, RUN_TIMEOUT_MS, TOTAL_TIMEOUT_MS, finishPublication, getPublishView, pendingChangesCached, lastDone, refreshPublication, startPublication } from '@/lib/publish/service';
import * as siteModule from '@/lib/publish/site';
import { buildPublicSite, type SiteSnapshot } from '@/lib/publish/site';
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

function fake(opts: { dispatchRunId?: string; dispatchError?: Error } = {}) {
  let next: RunCheck = { state: 'running', runId: 'r1' };
  let failDispatch = false;
  const publisher: Publisher = {
    dispatch: vi.fn(async () => {
      if (opts.dispatchError) throw opts.dispatchError;
      if (failDispatch) throw new Error('sin red');
      return { runId: opts.dispatchRunId ?? null };
    }),
    check: vi.fn(async () => next),
    tokenExpiration: async () => null,
  };
  const setNext = (r: RunCheck) => (next = r);
  return { publisher, finish: setNext, next: setNext, failDispatch: () => (failDispatch = true) };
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
    expect(v).toMatchObject({ canPublish: true, count: 0, changes: [], invalidSettings: [], running: null, lastFailed: null, lastFailedReason: null, lastDone: { numero: 1, by: null } });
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

  it('cuenta los cambios por pantalla, también para quien no publica', async () => {
    const duena = await makeMember(db);
    await cambiarTelefono(duena, '+52 998 407 8310');
    const [gaby] = await db.select().from(teamMember).where(eq(teamMember.name, 'Gaby'));
    await db.update(teamMember).set({ bio: 'Bio nueva.' }).where(eq(teamMember.id, gaby.id));
    const coach = await makeMember(db, { role: 'coach' });
    const view = await getPublishView(db, coach, storage);
    expect(view.changes).toEqual([]);
    expect(view.countByArea).toEqual({ estudio: 1, equipo: 1, galeria: 0 });
    expect((await getPublishView(db, duena, storage)).changes.find((c) => c.target.kind === 'member')).toMatchObject({ subject: 'Gaby' });
  });

  it('en "Ver como" la vista dice que no se publica', async () => {
    const duena = await makeMember(db);
    expect((await getPublishView(db, duena, storage)).readOnly).toBe(false);
    expect((await getPublishView(db, duena, storage, { readOnly: true })).readOnly).toBe(true);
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
    expect((await getPublishView(db, duena, storage)).running).toMatchObject({ numero: 2 });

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
    expect(await getPublishView(db, duena, storage)).toMatchObject({ count: 1, running: null, lastFailed: { numero: 2 }, lastFailedReason: 'construccion', lastDone: { numero: 1 } });
  });

  it('si GitHub no acepta el aviso, falla al momento y no queda nada en curso', async () => {
    const duena = await makeMember(db);
    const f = fake();
    f.failDispatch();
    await cambiarTelefono(duena, '+52 998 407 8310');
    await expect(startPublication(db, duena, f.publisher)).rejects.toThrow(PUBLISH_FAILED);
    expect(await row(2)).toMatchObject({ status: 'fallo', errorDetail: '[aviso] sin red' });
    expect(await getPublishView(db, duena, storage)).toMatchObject({ running: null, lastFailed: { numero: 2 }, lastFailedReason: 'aviso' });
  });

  it('sin encontrar la corrida, falla a los 30 minutos del aviso (a los 15 todavía no)', async () => {
    const duena = await makeMember(db);
    const f = fake();
    await cambiarTelefono(duena, '+52 998 407 8310');
    await startPublication(db, duena, f.publisher);
    f.finish({ state: 'not_found' });
    const started = (await row(2)).startedAt;
    await refreshPublication(db, f.publisher, new Date(started.getTime() + RUN_TIMEOUT_MS + 1000));
    expect((await row(2)).status).toBe('publicando');
    await refreshPublication(db, f.publisher, new Date(started.getTime() + TOTAL_TIMEOUT_MS + 1000));
    expect(await row(2)).toMatchObject({ status: 'fallo', errorDetail: 'Sin terminar 30 minutos después del aviso (not_found)' });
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

  it('revisa permiso y que haya cambios; una foto sin descripción sale como decorativa', async () => {
    const duena = await makeMember(db);
    const coach = await makeMember(db, { role: 'coach' });
    const f = fake();
    await expect(startPublication(db, duena, f.publisher)).rejects.toThrow(NOTHING_TO_PUBLISH);
    await cambiarTelefono(duena, '+52 998 407 8310');
    await expect(startPublication(db, coach, f.publisher)).rejects.toThrow('No tienes permiso');
    const img = await sharp({ create: { width: 1600, height: 1600, channels: 3, background: '#eee' } }).jpeg().toBuffer();
    const p = await storePhoto(db, storage, img, 'galeria_cuadrada', 'center', null);
    await saveGallerySlot(db, duena, 2, { photoId: p.id, alt: '' }, { expectedVersion: null });
    // Sin descripción no se detiene: la vista solo lo avisa y la copia la lleva con alt vacío.
    expect((await getPublishView(db, duena, storage)).missingAlt).toEqual([2]);
    const { numero } = await startPublication(db, duena, f.publisher);
    const espacio = ((await row(numero)).snapshot as SiteSnapshot).galeria.find((g) => g.slot === 2)!;
    expect(espacio.photo).not.toBeNull();
    expect(espacio.alt).toBe('');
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
    expect(v.changes.map((c) => c.summary)).toEqual(['Cambió la presentación de Gaby']);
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
    await refreshPublication(db, f.publisher, new Date(started.getTime() + TOTAL_TIMEOUT_MS + 1000));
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

  it('una corrida trabada que lleva 16 minutos trabajando no impide publicar', async () => {
    const duena = await makeMember(db);
    const f = fake();
    await cambiarTelefono(duena, '+52 998 407 8310');
    const now = new Date();
    const hace16 = new Date(now.getTime() - 16 * 60_000);
    await db.insert(publication).values({ status: 'publicando', snapshot: {}, requestedBy: duena.id, startedAt: hace16, runStartedAt: hace16 });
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

describe('publicar: número de corrida, aviso incierto y plazos', () => {
  it('guarda el número de corrida si GitHub lo devuelve', async () => {
    const duena = await makeMember(db);
    const f = fake({ dispatchRunId: '777' });
    await cambiarTelefono(duena, '+52 998 407 8310');
    const { numero } = await startPublication(db, duena, f.publisher);
    expect(await row(numero)).toMatchObject({ status: 'publicando', runId: '777' });
  });

  it('un aviso incierto deja la publicación en curso', async () => {
    const duena = await makeMember(db);
    const f = fake({ dispatchError: new DispatchUncertainError('x') });
    await cambiarTelefono(duena, '+52 998 407 8310');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { numero } = await startPublication(db, duena, f.publisher);
    warn.mockRestore();
    expect(await row(numero)).toMatchObject({ status: 'publicando', runId: null, errorDetail: null });
    expect((await getPublishView(db, duena, storage)).running).toMatchObject({ numero });
  });

  it('los 15 minutos cuentan desde que la corrida empieza, no desde la fila', async () => {
    const duena = await makeMember(db);
    const f = fake();
    await cambiarTelefono(duena, '+52 998 407 8310');
    const { numero } = await startPublication(db, duena, f.publisher);
    const t0 = (await row(numero)).startedAt.getTime();
    // 20 minutos en la fila: sigue en curso.
    f.next({ state: 'running', runId: '1' });
    await refreshPublication(db, f.publisher, new Date(t0 + 20 * 60_000));
    expect((await row(numero)).status).toBe('publicando');
    // Empieza a los 20 y se guarda cuándo empezó.
    f.next({ state: 'running', runId: '1', startedRunningAt: new Date(t0 + 20 * 60_000) });
    await refreshPublication(db, f.publisher, new Date(t0 + 20 * 60_000 + CHECK_EVERY_MS + 1));
    expect(await row(numero)).toMatchObject({ status: 'publicando', runStartedAt: new Date(t0 + 20 * 60_000) });
    // A los 29 lleva 9 de trabajo: sigue.
    f.next({ state: 'running', runId: '1' });
    await refreshPublication(db, f.publisher, new Date(t0 + 29 * 60_000));
    expect((await row(numero)).status).toBe('publicando');
    // A los 36 pasan 16 de trabajo: falla por la regla de los 15 minutos.
    await refreshPublication(db, f.publisher, new Date(t0 + 36 * 60_000));
    expect(await row(numero)).toMatchObject({ status: 'fallo', errorDetail: 'La corrida no terminó en 15 minutos (running)' });
  });

  it('si empieza pronto, los 15 minutos de trabajo bastan para fallar antes de los 30', async () => {
    const duena = await makeMember(db);
    const f = fake();
    await cambiarTelefono(duena, '+52 998 407 8310');
    const { numero } = await startPublication(db, duena, f.publisher);
    const t0 = (await row(numero)).startedAt.getTime();
    f.next({ state: 'running', runId: '1', startedRunningAt: new Date(t0 + 60_000) });
    await refreshPublication(db, f.publisher, new Date(t0 + 15 * 60_000));
    expect((await row(numero)).status).toBe('publicando');
    await refreshPublication(db, f.publisher, new Date(t0 + 17 * 60_000));
    expect(await row(numero)).toMatchObject({ status: 'fallo', errorDetail: 'La corrida no terminó en 15 minutos (running)' });
  });

  it('a los 30 minutos del aviso falla aunque siga en la fila', async () => {
    const duena = await makeMember(db);
    const f = fake();
    await cambiarTelefono(duena, '+52 998 407 8310');
    const { numero } = await startPublication(db, duena, f.publisher);
    const t0 = (await row(numero)).startedAt.getTime();
    f.next({ state: 'running', runId: '1' });
    await refreshPublication(db, f.publisher, new Date(t0 + 29 * 60_000));
    expect((await row(numero)).status).toBe('publicando');
    await refreshPublication(db, f.publisher, new Date(t0 + 31 * 60_000));
    expect((await row(numero)).status).toBe('fallo');
  });

  it('sin hora dada, usa el reloj de Postgres', async () => {
    const duena = await makeMember(db);
    const f = fake();
    await cambiarTelefono(duena, '+52 998 407 8310');
    const { numero } = await startPublication(db, duena, f.publisher);
    const antes = Date.now();
    await refreshPublication(db, f.publisher);
    const { checkedAt } = await row(numero);
    expect(checkedAt).toBeInstanceOf(Date);
    expect(Math.abs(checkedAt!.getTime() - antes)).toBeLessThan(60_000);
  });
});

describe('publicar: quién, cuándo y qué entra', () => {
  it('quién y cuándo es por campo: cambiar el WhatsApp no se atribuye a quien cambió el teléfono', async () => {
    const duena = await makeMember(db, { name: 'Ximena' });
    const otra = await makeMember(db, { name: 'Valeria' });
    const { value: contacto, version: v1 } = (await getSetting(db, 'contacto'))!;
    await saveSetting(db, duena, 'contacto', { ...contacto, telefono: '998 000 0000' }, { expectedVersion: v1 });
    await saveSetting(db, otra, 'contacto', { ...contacto, telefono: '998 000 0000', whatsapp: '529981112233' }, { expectedVersion: v1 + 1 });
    const view = await getPublishView(db, duena, storage);
    expect(view.changes.find((c) => c.id === 'estudio:contacto.telefono')!.who).toBe('Ximena');
    expect(view.changes.find((c) => c.id === 'estudio:contacto.whatsapp')!.who).toBe('Valeria');
    const [log] = await db.select().from(auditLog).where(eq(auditLog.actorId, otra.id));
    expect(log.fields).toEqual(['whatsapp']);
  });

  it('quién y cuándo aparece aunque la edición haya empezado justo antes de la publicación anterior', async () => {
    const duena = await makeMember(db, { name: 'Ximena' });
    const done = (await lastDone(db))!;
    // La entrada de la bitácora tiene fecha 1 minuto antes del inicio de la última publicación lista…
    await db.insert(auditLog).values({
      actorId: duena.id,
      action: 'estudio.guardar',
      entity: 'estudio',
      entityId: 'contacto',
      fields: ['telefono'],
      summary: 'x',
      createdAt: new Date(done.startedAt.getTime() - 60_000),
    });
    // …y el teléfono guardado es distinto del publicado.
    const { value: contacto } = (await getSetting(db, 'contacto'))!;
    await db.update(setting).set({ value: { ...contacto, telefono: '+52 998 000 0000' } }).where(eq(setting.key, 'contacto'));
    const view = await getPublishView(db, duena, storage);
    expect(view.changes.find((c) => c.id === 'estudio:contacto.telefono')!.who).toBe('Ximena');
  });

  it('una entrada sin campos (de antes de 1D) vale para cualquier campo de esa cosa', async () => {
    const duena = await makeMember(db, { name: 'Ximena' });
    await cambiarTelefono(duena, '+52 998 407 8310');
    await db.update(auditLog).set({ fields: null }).where(eq(auditLog.action, 'estudio.guardar'));
    expect((await getPublishView(db, duena, storage)).changes[0].who).toBe('Ximena');
  });

  it('una solicitud aprobada cuenta como cambio sin publicar (approvedUnpublished)', async () => {
    const duena = await makeMember(db, { name: 'Ximena' });
    const coach = await makeMember(db, { role: 'coach' });
    const f = fake();
    const [gaby] = await db.select().from(teamMember).where(eq(teamMember.name, 'Gaby'));
    await db.update(teamMember).set({ userId: coach.id }).where(eq(teamMember.id, gaby.id));
    await submitProfileChange(db, coach, { bio: 'Bio aprobada.', certification: gaby.certification, photoId: null });
    const [req] = await db.select().from(profileChangeRequest);
    const [fresh] = await db.select().from(teamMember).where(eq(teamMember.id, gaby.id));
    await approveProfileChange(db, duena, req.id, {}, { seenUpdatedAt: req.updatedAt.toISOString(), seenMemberVersion: fresh.version });

    // Sale en la vista con quién lo aprobó, y la coach ve que todavía no está en la página.
    const view = await getPublishView(db, duena, storage);
    expect(view.changes.find((c) => c.id === `equipo:${gaby.id}:bio`)).toMatchObject({ summary: 'Cambió la presentación de Gaby', who: 'Ximena' });
    expect((await loadProfileData(db, coach))!.approvedUnpublished).toBe(true);
    // La copia publicada (la que sirve la puerta pública) sigue con la bio de antes.
    expect(((await lastDone(db))!.snapshot as SiteSnapshot).equipo.find((m) => m.id === gaby.id)!.bio).toBe(gaby.bio);

    const { numero } = await startPublication(db, duena, f.publisher);
    await finishPublication(db, numero, true, 'ok');
    expect(((await lastDone(db))!.snapshot as SiteSnapshot).equipo.find((m) => m.id === gaby.id)!.bio).toBe('Bio aprobada.');
    expect((await loadProfileData(db, coach))!.approvedUnpublished).toBe(false);
    expect((await getPublishView(db, duena, storage)).count).toBe(0);
  });

  it('la copia incluye las fotos de la galería', async () => {
    const duena = await makeMember(db, { name: 'Ximena' });
    const img = await sharp({ create: { width: 1600, height: 1600, channels: 3, background: '#ddd' } }).jpeg().toBuffer();
    const p = await storePhoto(db, storage, img, 'galeria_cuadrada', 'center', null);
    await saveGallerySlot(db, duena, 2, { photoId: p.id, alt: 'Alumnas en el reformer' }, { expectedVersion: null });
    const slot = (await buildPublicSite(db)).galeria.find((g) => g.slot === 2)!;
    expect(slot).toMatchObject({ slot: 2, alt: 'Alumnas en el reformer', photo: { id: p.id } });
    expect(slot.photo!.smallKey).toEqual(expect.any(String));
    expect(slot.photo!.largeKey).toEqual(expect.any(String));
    expect(slot.photo!.smallKey).not.toBe(slot.photo!.largeKey);
    const [log] = await db.select().from(auditLog).where(eq(auditLog.action, 'galeria.guardar'));
    expect(log.fields).toEqual(['photo', 'alt']);
    const view = await getPublishView(db, duena, storage);
    expect(view.changes.find((c) => c.id === 'galeria:2:photo')).toMatchObject({ who: 'Ximena', subject: '«Galería, arriba» de Inicio', after: { type: 'photo', shape: 'horizontal', aspect: 544 / 260, square: false } });
  });

  it('no deja publicar si un ajuste guardado ya no pasa su esquema', async () => {
    const duena = await makeMember(db);
    const f = fake();
    await db.update(setting).set({ value: { telefono: '', whatsapp: 'x', correo: 'no' } }).where(eq(setting.key, 'contacto'));
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    await expect(startPublication(db, duena, f.publisher)).rejects.toThrow('Antes de publicar: Contacto tiene un dato que no sirve.');
    err.mockRestore();
    expect(f.publisher.dispatch).not.toHaveBeenCalled();
    expect(await getPublishView(db, duena, storage)).toMatchObject({ running: null, invalidSettings: ['Contacto'] });
    const otra = await makeMember(db, { permissions: ['estudio.ver'] });
    expect((await getPublishView(db, otra, storage)).invalidSettings).toEqual([]);
  });
});

describe('publicar: reutilización del estado', () => {
  it('pendingChangesCached no vuelve a armar la copia si nada cambió', async () => {
    const duena = await makeMember(db);
    const spy = vi.spyOn(siteModule, 'buildPublicSite');
    await pendingChangesCached(db);
    await pendingChangesCached(db);
    expect(spy).toHaveBeenCalledTimes(1);
    const rec = (await getSetting(db, 'redes'))!;
    await saveSetting(db, duena, 'redes', { ...rec.value, instagram: 'https://instagram.com/otra' }, { expectedVersion: rec.version });
    await pendingChangesCached(db);
    expect(spy).toHaveBeenCalledTimes(2);
    spy.mockRestore();
  });

  it('getPublishView reutiliza la copia y aprobar una solicitud la invalida', async () => {
    const duena = await makeMember(db);
    const coach = await makeMember(db, { role: 'coach' });
    const spy = vi.spyOn(siteModule, 'buildPublicSite');
    await getPublishView(db, duena, storage);
    await getPublishView(db, duena, storage);
    expect(spy).toHaveBeenCalledTimes(1);
    const [gaby] = await db.select().from(teamMember).where(eq(teamMember.name, 'Gaby'));
    await db.update(teamMember).set({ userId: coach.id }).where(eq(teamMember.id, gaby.id));
    await submitProfileChange(db, coach, { bio: 'Bio aprobada.', certification: gaby.certification, photoId: null });
    const [req] = await db.select().from(profileChangeRequest);
    const [fresh] = await db.select().from(teamMember).where(eq(teamMember.id, gaby.id));
    await approveProfileChange(db, duena, req.id, {}, { seenUpdatedAt: req.updatedAt.toISOString(), seenMemberVersion: fresh.version });
    const v = await getPublishView(db, duena, storage);
    expect(v.changes.map((c) => c.summary)).toEqual(['Cambió la presentación de Gaby']);
    spy.mockRestore();
  });
});

describe('publicar: lo que hace Soporte ya está aprobado', () => {
  async function fotoEnGaleria(actor: Awaited<ReturnType<typeof makeMember>>) {
    const img = await sharp({ create: { width: 1600, height: 1600, channels: 3, background: '#ddd' } }).jpeg().toBuffer();
    const p = await storePhoto(db, storage, img, 'galeria_cuadrada', 'center', null);
    await saveGallerySlot(db, actor, 2, { photoId: p.id, alt: 'Alumnas en el reformer' }, { expectedVersion: null });
  }

  it('si solo cambió Soporte, el estudio ve todo publicado y Soporte sí lo ve', async () => {
    const gerente = await makeMember(db, { name: 'Ximena' });
    const soporte = await makeMember(db, { name: 'Soporte', support: true });
    await cambiarTelefono(soporte, '+52 998 407 8310');
    const v = await getPublishView(db, gerente, storage);
    expect(v).toMatchObject({ count: 0, changes: [], countByArea: { estudio: 0, equipo: 0, galeria: 0 } });
    const coach = await makeMember(db, { role: 'coach' });
    expect((await getPublishView(db, coach, storage)).count).toBe(0);
    const s = await getPublishView(db, soporte, storage);
    expect(s.count).toBe(1);
    expect(s.changes.map((c) => c.summary)).toEqual(['Cambió el teléfono del estudio']);
    // Soporte publica desde su cuenta: la publicación lleva todo.
    const { publisher } = fake();
    await expect(startPublication(db, soporte, publisher)).resolves.toMatchObject({ numero: expect.any(Number) });
  });

  it('si después la gerente cambia lo mismo, sale con su nombre', async () => {
    const gerente = await makeMember(db, { name: 'Ximena' });
    const soporte = await makeMember(db, { name: 'Soporte', support: true });
    await cambiarTelefono(soporte, '+52 998 407 8310');
    await cambiarTelefono(gerente, '+52 998 407 8311');
    const v = await getPublishView(db, gerente, storage);
    expect(v.count).toBe(1);
    expect(v.changes[0]).toMatchObject({ summary: 'Cambió el teléfono del estudio', who: 'Ximena' });
  });

  it('si la gerente cambia y después Soporte toca lo mismo, se oculta para la gerente', async () => {
    const gerente = await makeMember(db, { name: 'Ximena' });
    const soporte = await makeMember(db, { name: 'Soporte', support: true });
    await cambiarTelefono(gerente, '+52 998 407 8310');
    expect((await getPublishView(db, gerente, storage)).count).toBe(1);
    await cambiarTelefono(soporte, '+52 998 407 8311');
    expect(await getPublishView(db, gerente, storage)).toMatchObject({ count: 0, changes: [] });
    expect((await getPublishView(db, soporte, storage)).count).toBe(1);
  });

  it('con un cambio de Soporte y otro de la gerente, la gerente ve solo el suyo', async () => {
    const gerente = await makeMember(db, { name: 'Ximena' });
    const soporte = await makeMember(db, { name: 'Soporte', support: true });
    await cambiarTelefono(soporte, '+52 998 407 8310');
    await fotoEnGaleria(gerente);
    const v = await getPublishView(db, gerente, storage);
    expect(v.count).toBe(v.changes.length);
    expect(v.changes.every((c) => c.target.kind === 'gallery' && c.who === 'Ximena')).toBe(true);
    expect(v.countByArea.estudio).toBe(0);
    expect(v.countByArea.galeria).toBe(v.count);
    expect((await getPublishView(db, soporte, storage)).count).toBe(v.count + 1);
    // Al publicar, la bitácora cuenta solo lo que ella revisó.
    const { publisher } = fake();
    await startPublication(db, gerente, publisher);
    const [log] = await db.select().from(auditLog).where(eq(auditLog.action, 'web.publicar'));
    expect(log.summary).toBe(`Publicó la página (${v.count === 1 ? '1 cambio' : `${v.count} cambios`})`);
  });
});

