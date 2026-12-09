import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { publication, teamMember } from '@/db/schema';
import { loadMember, type Member } from '@/lib/member';
import { syncCatalog } from '@/lib/permissions/service';
import type { Publisher } from '@/lib/publish/providers';
import { estaPublicada } from '@/lib/publish/service';
import { buildPublicSite } from '@/lib/publish/site';
import { ensureStartupPublication } from '@/lib/publish/startup';
import { VIEW_AS_BLOCKED, type PanelSession } from '@/lib/view-as';
import { createTestDb, makeMember } from './helpers/db';

/*
 * Esconder, quitar o volver a enseñar a una coach cambia lo que la web enseña: piden reconstruirla en seguida, como guardar
 * un paquete (decidido por el usuario el 2026-12-08; M-3 de la revisión de calidad de la 2.7). Su ficha (foto, texto)
 * sigue esperando a «Publicar».
 */

const state = vi.hoisted(() => ({ session: null as (PanelSession & { sessionId: string }) | null, despues: [] as (() => unknown)[], fallaLectura: false }));
vi.mock('@/lib/session', () => ({
  requirePanelSession: async () => state.session,
  getPanelSession: async () => state.session,
  requireMember: async () => state.session && (state.session.viewed ?? state.session.real),
}));
vi.mock('next/cache', () => ({ revalidatePath: () => {} }));
// Para la prueba de N-2: la lectura de lo publicado puede fallar después de guardar.
vi.mock('@/lib/publish/service', async (orig) => {
  const m = await orig<typeof import('@/lib/publish/service')>();
  return { ...m, estaPublicada: (...a: Parameters<typeof m.estaPublicada>) => (state.fallaLectura ? Promise.reject(new Error('sin base')) : m.estaPublicada(...a)) };
});
vi.mock('next/server', async (orig) => ({
  ...(await orig<typeof import('next/server')>()),
  after: (fn: () => unknown) => {
    state.despues.push(fn);
  },
}));

const { removeTeamMemberAction, restoreTeamMemberAction, setTeamVisibleAction, updateTeamMemberAction } = await import('@/app/panel/equipo/actions');

let db: Db;
let gaby: string;
beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
  (globalThis as unknown as { __lumaDb?: Db }).__lumaDb = db;
  await ensureStartupPublication(db);
  [{ id: gaby }] = await db.insert(teamMember).values({ name: 'Gaby', role: 'Instructora', kind: 'instructora', sortOrder: 1 }).returning({ id: teamMember.id });
  // Gaby ya sale en la página: la publicación 1 la lleva.
  await db.update(publication).set({ snapshot: await buildPublicSite(db) }).where(eq(publication.numero, 1));
  state.session = null;
  state.despues = [];
  state.fallaLectura = false;
});
afterEach(() => {
  delete (globalThis as { __lumaPublisher?: Publisher }).__lumaPublisher;
});

const miembro = async (id: string) => (await loadMember(db, id)) as Member;
const entra = async (real: { id: string }, viewed?: { id: string }) => {
  state.session = { real: await miembro(real.id), viewed: viewed ? await miembro(viewed.id) : null, viewAsEnded: false, sessionId: 's' };
};
function publicador() {
  const pedidas: number[] = [];
  (globalThis as { __lumaPublisher?: Publisher }).__lumaPublisher = {
    dispatch: async (numero) => {
      pedidas.push(numero);
      return { runId: null };
    },
    check: async () => ({ state: 'running' }),
    tokenExpiration: async () => null,
  };
  return pedidas;
}
async function despues() {
  for (const fn of state.despues.splice(0)) await fn();
}
const version = async () => (await db.select({ v: teamMember.version }).from(teamMember).where(eq(teamMember.id, gaby)))[0].v;

describe('esconder, quitar y volver a enseñar a una coach', () => {
  it('esconderla pide reconstruir la web, después de responder', async () => {
    const pedidas = publicador();
    await entra(await makeMember(db, { role: 'duena' }));
    expect(await setTeamVisibleAction(gaby, false)).toMatchObject({ ok: true });
    expect(pedidas).toEqual([]); // todavía no: va después de responder
    expect(state.despues).toHaveLength(1);
    await despues();
    expect(pedidas).toEqual([1]);
  });

  it('volver a enseñarla también la pide', async () => {
    await db.update(teamMember).set({ visible: false }).where(eq(teamMember.id, gaby));
    await entra(await makeMember(db, { role: 'duena' }));
    expect(await setTeamVisibleAction(gaby, true)).toMatchObject({ ok: true });
    expect(state.despues).toHaveLength(1);
  });

  it('quitarla del equipo y su «Deshacer» la piden', async () => {
    await entra(await makeMember(db, { role: 'duena' }));
    expect(await removeTeamMemberAction(gaby, await version())).toMatchObject({ ok: true });
    expect(state.despues).toHaveLength(1);
    expect(await restoreTeamMemberAction(gaby)).toMatchObject({ ok: true });
    expect(state.despues).toHaveLength(2);
  });

  it('si no sale (choque, sin permiso), no pide', async () => {
    await entra(await makeMember(db, { role: 'duena' }));
    expect(await removeTeamMemberAction(gaby, (await version()) + 5)).toMatchObject({ ok: false });
    await entra(await makeMember(db, { role: 'coach' }));
    expect(await setTeamVisibleAction(gaby, false)).toMatchObject({ ok: false });
    expect(await removeTeamMemberAction(gaby, await version())).toMatchObject({ ok: false });
    expect(state.despues).toHaveLength(0);
    expect((await db.select().from(teamMember).where(eq(teamMember.id, gaby)))[0]).toMatchObject({ visible: true, removedAt: null });
  });

  it('a quien nunca salió en la página, esconderla, mostrarla o quitarla no cambia la web: no pide (M-5 de la revisión)', async () => {
    const [{ id: nueva }] = await db.insert(teamMember).values({ name: 'Sofía', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning({ id: teamMember.id });
    expect(await estaPublicada(db, nueva)).toBe(false);
    expect(await estaPublicada(db, gaby)).toBe(true);
    expect(await estaPublicada(db, 'no-es-uuid')).toBe(false);
    await entra(await makeMember(db, { role: 'duena' }));
    expect(await setTeamVisibleAction(nueva, false)).toMatchObject({ ok: true });
    expect(await setTeamVisibleAction(nueva, true)).toMatchObject({ ok: true });
    const v = (await db.select({ v: teamMember.version }).from(teamMember).where(eq(teamMember.id, nueva)))[0].v;
    expect(await removeTeamMemberAction(nueva, v)).toMatchObject({ ok: true });
    expect(await restoreTeamMemberAction(nueva)).toMatchObject({ ok: true });
    expect(state.despues).toHaveLength(0);
  });

  it('a la nueva que va en la publicación que está corriendo, esconderla o quitarla sí pide (N-1 de la re-revisión)', async () => {
    const [{ id: nueva }] = await db.insert(teamMember).values({ name: 'Sofía', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning({ id: teamMember.id });
    // Se publicó con Sofía y la publicación todavía no termina: al terminar, la web la va a enseñar.
    await db.insert(publication).values({ status: 'publicando', snapshot: await buildPublicSite(db) });
    expect(await estaPublicada(db, nueva)).toBe(true);
    await entra(await makeMember(db, { role: 'duena' }));
    expect(await setTeamVisibleAction(nueva, false)).toMatchObject({ ok: true });
    expect(state.despues).toHaveLength(1);
    const v = (await db.select({ v: teamMember.version }).from(teamMember).where(eq(teamMember.id, nueva)))[0].v;
    expect(await removeTeamMemberAction(nueva, v)).toMatchObject({ ok: true });
    expect(state.despues).toHaveLength(2);
  });

  it('si no se puede leer lo publicado, la acción guardada no da error y pide reconstruir por si acaso (N-2 de la re-revisión)', async () => {
    const errores = vi.spyOn(console, 'error').mockImplementation(() => {});
    await entra(await makeMember(db, { role: 'duena' }));
    state.fallaLectura = true;
    expect(await setTeamVisibleAction(gaby, false)).toMatchObject({ ok: true });
    expect(state.despues).toHaveLength(1);
    expect((await db.select().from(teamMember).where(eq(teamMember.id, gaby)))[0]).toMatchObject({ visible: false });
    errores.mockRestore();
  });

  it('su ficha (foto, texto) sigue esperando a «Publicar»: guardarla no pide', async () => {
    await entra(await makeMember(db, { role: 'duena' }));
    const input = { name: 'Gaby', role: 'Instructora', certification: '', bio: 'Bio nueva.', kind: 'instructora', photoId: null };
    expect(await updateTeamMemberAction(gaby, input, await version(), false)).toMatchObject({ ok: true });
    expect(state.despues).toHaveLength(0);
  });

  it('en «Ver como» no se guarda nada (y no se pide reconstruir)', async () => {
    publicador();
    await entra(await makeMember(db, { role: 'duena' }), await makeMember(db, { role: 'recepcion' }));
    expect(await setTeamVisibleAction(gaby, false)).toEqual({ ok: false, message: VIEW_AS_BLOCKED });
    expect(await removeTeamMemberAction(gaby, await version())).toEqual({ ok: false, message: VIEW_AS_BLOCKED });
    expect(await restoreTeamMemberAction(gaby)).toEqual({ ok: false, message: VIEW_AS_BLOCKED });
    expect(state.despues).toHaveLength(0);
    expect((await db.select().from(teamMember).where(eq(teamMember.id, gaby)))[0]).toMatchObject({ visible: true, removedAt: null });
  });
});
