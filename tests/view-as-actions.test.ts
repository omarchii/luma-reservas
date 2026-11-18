import { desc } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { auditLog } from '@/db/schema';
import { loadMember, type Member } from '@/lib/member';
import { syncCatalog } from '@/lib/permissions/service';
import { VIEW_AS_BLOCKED, VIEW_AS_COOKIE, VIEW_AS_COOKIE_SECONDS, VIEW_AS_ENDED, readViewAs, type PanelSession } from '@/lib/view-as';
import { createTestDb, makeMember } from './helpers/db';

// La sesión y las cookies de Next se reemplazan por unas de prueba; la base es una en memoria.
const state = vi.hoisted(() => ({
  session: null as (PanelSession & { viewAsEnded: boolean; sessionId: string }) | null,
  cookies: new Map<string, { value: string; maxAge?: number }>(),
}));
vi.mock('@/lib/session', () => ({
  requirePanelSession: async () => state.session,
  getPanelSession: async () => state.session,
  requireMember: async () => state.session && (state.session.viewed ?? state.session.real),
  viewAsSecret: async () => 'secreto-de-prueba-con-mas-de-32-letras',
}));
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (k: string) => state.cookies.get(k),
    set: (k: string, value: string, o: { maxAge?: number }) => state.cookies.set(k, { value, maxAge: o.maxAge }),
    delete: (k: string) => state.cookies.delete(k),
  }),
}));
vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw new Error(`redirect:${to}`);
  },
}));
vi.mock('next/cache', () => ({ revalidatePath: () => {} }));

const { startViewAsAction, stopViewAsAction } = await import('@/app/panel/ver-como/actions');
const { POST: uploadPhoto } = await import('@/app/api/fotos/route');

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
  (globalThis as unknown as { __lumaDb?: Db }).__lumaDb = db;
  state.cookies.clear();
  state.session = null;
});

async function load(opts: Parameters<typeof makeMember>[1] = {}): Promise<Member> {
  return (await loadMember(db, (await makeMember(db, opts)).id))!;
}
const as = (real: Member, viewed: Member | null = null, viewAsEnded = false) => ({ real, viewed, viewAsEnded, sessionId: 'sesion-1' });

describe('startViewAsAction', () => {
  it('la dueña empieza: queda en la bitácora y la cookie firmada dura más que la firma', async () => {
    const duena = await load({ name: 'Ximena' });
    const coach = await load({ name: 'Gaby', role: 'coach' });
    state.session = as(duena);
    expect(await startViewAsAction(coach.id)).toEqual({ ok: true, data: undefined });
    const c = state.cookies.get(VIEW_AS_COOKIE)!;
    expect(c.maxAge).toBe(VIEW_AS_COOKIE_SECONDS);
    expect(readViewAs('secreto-de-prueba-con-mas-de-32-letras', 'sesion-1', c.value)).toEqual({ status: 'valid', targetId: coach.id });
    const [entry] = await db.select().from(auditLog).orderBy(desc(auditLog.createdAt));
    expect(entry).toMatchObject({ actorId: duena.id, action: 'cuenta.ver_como', entityId: coach.id });
  });

  it('no puede quien no maneja cuentas, ni con una cuenta desactivada, ni desde otro Ver como', async () => {
    const duena = await load();
    const coach = await load({ role: 'coach' });
    const otra = await load({ role: 'recepcion' });
    const off = await makeMember(db, { active: false });

    state.session = as(coach);
    expect(await startViewAsAction(duena.id)).toMatchObject({ ok: false });
    state.session = as(duena);
    expect(await startViewAsAction(off.id)).toMatchObject({ ok: false });
    expect(await startViewAsAction(duena.id)).toMatchObject({ ok: false });
    state.session = as(duena, coach);
    expect(await startViewAsAction(otra.id)).toMatchObject({ ok: false, message: VIEW_AS_BLOCKED });
    state.session = as(duena, null, true);
    expect(await startViewAsAction(otra.id)).toMatchObject({ ok: false, message: VIEW_AS_ENDED });

    expect(state.cookies.has(VIEW_AS_COOKIE)).toBe(false);
    expect(await db.select().from(auditLog)).toHaveLength(0);
  });
});

describe('stopViewAsAction', () => {
  it('borra la cookie, anota en la bitácora y vuelve a la ficha', async () => {
    const duena = await load();
    const coach = await load({ role: 'coach' });
    state.cookies.set(VIEW_AS_COOKIE, { value: 'x' });
    state.session = as(duena, coach);
    await expect(stopViewAsAction()).rejects.toThrow(`redirect:/panel/usuarios/${coach.id}`);
    expect(state.cookies.has(VIEW_AS_COOKIE)).toBe(false);
    const [entry] = await db.select().from(auditLog);
    expect(entry).toMatchObject({ action: 'cuenta.ver_como_fin', entityId: coach.id });
  });

  it('si ya terminó solo, también borra la cookie', async () => {
    const duena = await load();
    state.cookies.set(VIEW_AS_COOKIE, { value: 'x' });
    state.session = as(duena, null, true);
    await expect(stopViewAsAction()).rejects.toThrow('redirect:/panel');
    expect(state.cookies.has(VIEW_AS_COOKIE)).toBe(false);
    const [entry] = await db.select().from(auditLog);
    expect(entry).toMatchObject({ actorId: duena.id, action: 'cuenta.ver_como_fin', summary: 'Volvió a su cuenta (el modo Ver como ya había terminado)' });
  });

  it('sin Ver como no anota nada', async () => {
    state.session = as(await load());
    await expect(stopViewAsAction()).rejects.toThrow('redirect:/panel');
    expect(await db.select().from(auditLog)).toHaveLength(0);
  });
});

describe('subir foto', () => {
  const post = () => uploadPhoto(new Request('http://localhost/api/fotos', { method: 'POST', body: new FormData() }));

  it('en Ver como, o si terminó solo, responde 403 sin leer la foto', async () => {
    const duena = await load();
    const coach = await load({ role: 'coach' });
    state.session = as(duena, coach);
    let res = await post();
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ ok: false, message: VIEW_AS_BLOCKED });

    state.session = as(duena, null, true);
    res = await post();
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ ok: false, message: VIEW_AS_ENDED });
  });

  it('un Content-Length que no es número cuenta como si faltara (411)', async () => {
    state.session = as(await load());
    for (const length of ['abc', '-5', '1e9', '']) {
      const res = await uploadPhoto(new Request('http://localhost/api/fotos', { method: 'POST', headers: { 'content-length': length } }));
      expect(res.status, length).toBe(411);
    }
  });

  it('sin Ver como sigue a la revisión normal', async () => {
    state.session = as(await load());
    expect((await post()).status).not.toBe(403);
  });
});
