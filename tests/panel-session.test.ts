import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { session } from '@/db/schema';
import { createAuth, PANEL_SESSION_DAYS, type Auth } from '@/lib/auth';
import { syncCatalog } from '@/lib/permissions/service';
import { VIEW_AS_COOKIE, signViewAs } from '@/lib/view-as';
import { makeMember } from './helpers/db';
import { createTestDb } from './helpers/db';

// F13 de la revisión de la 5a (decisión del usuario, 2026-12-14): la sesión del panel se renueva sola con el uso y solo
// pide entrar de nuevo si pasan 7 días sin abrirlo. Antes, una página del servidor alargaba la sesión en la base pero no
// podía escribir la cookie (nextCookies se traga el error): la base decía 7 días más y la cookie, escrita al entrar, se
// vencía a los 7 días aunque se usara a diario. Como en la app de la alumna (tests/alumna-session.test.ts): la página no
// renueva; renuevan el navegador (RefreshPanelSession, por /api/auth/get-session) y las acciones, que sí escriben cookies.
// La sesión es la de verdad (Better Auth sobre una base en memoria); solo se reemplazan los encabezados de Next.
const state = vi.hoisted(() => ({ cookie: '', action: false }));
vi.mock('server-only', () => ({}));
vi.mock('@/lib/email', () => ({ sendEmail: async () => undefined }));
vi.mock('next/headers', () => {
  const pares = () => new Map(state.cookie.split('; ').filter(Boolean).map((c) => [c.slice(0, c.indexOf('=')), c.slice(c.indexOf('=') + 1)] as const));
  return {
    headers: async () => new Headers({ ...(state.cookie ? { cookie: state.cookie } : {}), ...(state.action ? { 'next-action': 'abc123' } : {}) }),
    cookies: async () => ({ get: (name: string) => (pares().has(name) ? { name, value: pares().get(name)! } : undefined) }),
  };
});

const DAY = 86_400_000;
const BASE = 'http://localhost:3000';
const PASSWORD = 'gaby-nueva-123';
const g = globalThis as unknown as { __lumaDb?: Db; __lumaAuth?: Auth };

let db: Db;
let auth: Auth;
let n = 0;

beforeAll(() => {
  process.env.BETTER_AUTH_URL = BASE;
});
afterAll(() => {
  g.__lumaDb = undefined;
  g.__lumaAuth = undefined;
});

beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
  auth = createAuth(db);
  g.__lumaDb = db;
  g.__lumaAuth = auth;
  state.cookie = '';
  state.action = false;
});

const { getPanelSession } = await import('@/lib/session');

/** Entra con correo y contraseña, como en la pantalla, y deja su cookie para las siguientes «peticiones». */
async function enter() {
  const { id } = await makeMember(db, { role: 'duena' });
  const ctx = await auth.$context;
  await ctx.internalAdapter.linkAccount({ userId: id, providerId: 'credential', accountId: id, password: await ctx.password.hash(PASSWORD) });
  n += 1;
  const res = await auth.handler(
    new Request(`${BASE}/api/auth/sign-in/email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: BASE, 'x-real-ip': `10.3.0.${(n % 250) + 1}` },
      body: JSON.stringify({ email: `${id}@prueba.mx`, password: PASSWORD }),
    }),
  );
  expect(res.status).toBe(200);
  state.cookie = res.headers.get('set-cookie')!.split(';')[0];
  return id;
}

/** La sesión de la base a `dias` de vencer: como si hubiera entrado hace (7 - dias) días. */
async function venceEn(id: string, dias: number) {
  const at = new Date(Date.now() + dias * DAY);
  await db.update(session).set({ expiresAt: at }).where(eq(session.userId, id));
  return at;
}

async function expiresAt(id: string) {
  const [s] = await db.select().from(session).where(eq(session.userId, id));
  return s.expiresAt;
}

describe('la renovación de la sesión del panel', () => {
  it('dura 7 días desde la última vez que se usó', () => {
    expect(PANEL_SESSION_DAYS).toBe(7);
  });

  it('una sesión de hace días no se alarga en la base desde una página (ahí la cookie no se puede escribir)', async () => {
    const id = await enter();
    const antes = await venceEn(id, 3);
    expect(await getPanelSession()).not.toBeNull();
    expect((await expiresAt(id)).getTime()).toBe(antes.getTime());
  });

  it('desde una acción de servidor, sí (ahí la cookie sí se escribe)', async () => {
    const id = await enter();
    await venceEn(id, 3);
    state.action = true;
    expect(await getPanelSession()).not.toBeNull();
    expect(Math.round(((await expiresAt(id)).getTime() - Date.now()) / DAY)).toBe(PANEL_SESSION_DAYS);
  });

  it('lo que pide el navegador al abrir el panel (/api/auth/get-session) alarga la base y la cookie juntas, con la misma sesión', async () => {
    const id = await enter();
    await venceEn(id, 3);
    const [antes] = await db.select().from(session).where(eq(session.userId, id));
    const res = await auth.handler(new Request(`${BASE}/api/auth/get-session`, { headers: { cookie: state.cookie, Origin: BASE } }));
    expect(res.status).toBe(200);
    const [despues] = await db.select().from(session).where(eq(session.userId, id));
    expect(Math.round((despues.expiresAt.getTime() - Date.now()) / DAY)).toBe(PANEL_SESSION_DAYS);
    const setCookie = res.headers.get('set-cookie') ?? '';
    expect(setCookie).toContain(state.cookie);
    expect(setCookie).toMatch(new RegExp(`Max-Age=${PANEL_SESSION_DAYS * 24 * 60 * 60}\\b`));
    // El mismo token y el mismo id: «Ver como», que va firmado con el id de la sesión, sigue valiendo.
    expect(despues.id).toBe(antes.id);
    expect(despues.token).toBe(antes.token);
  });

  it('«Ver como» sigue igual: la página la ve sin renovar, y tras renovar sigue valiendo', async () => {
    const id = await enter();
    const { id: coach } = await makeMember(db, { role: 'coach', name: 'Cami' });
    const s0 = await getPanelSession();
    const firma = signViewAs((await auth.$context).secret, s0!.sessionId, coach);
    state.cookie = `${state.cookie}; ${VIEW_AS_COOKIE}=${firma}`;
    await venceEn(id, 3);
    expect((await getPanelSession())?.viewed?.name).toBe('Cami');
    await auth.handler(new Request(`${BASE}/api/auth/get-session`, { headers: { cookie: state.cookie, Origin: BASE } }));
    state.action = true;
    expect((await getPanelSession())?.viewed?.name).toBe('Cami');
  });

  it('si su sesión se borra a media renovación (salió en otra pestaña), no hay nadie: no es una falla', async () => {
    const id = await enter();
    await venceEn(id, 3);
    const { internalAdapter } = await auth.$context;
    const update = internalAdapter.updateSession;
    // Entre leer la sesión y renovarla, otra petición la borra: Better Auth responde 401.
    const spy = vi.spyOn(internalAdapter, 'updateSession').mockImplementation(async (...args) => {
      await db.delete(session).where(eq(session.userId, id));
      return update(...args);
    });
    state.action = true;
    expect(await getPanelSession()).toBeNull();
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });

  it('con la cuenta desactivada no hay nadie, desde una página ni desde una acción', async () => {
    const id = await enter();
    const { user } = await import('@/db/schema');
    await db.update(user).set({ active: false }).where(eq(user.id, id));
    expect(await getPanelSession()).toBeNull();
    state.action = true;
    expect(await getPanelSession()).toBeNull();
  });

  it('el armazón del panel monta la renovación desde el navegador', () => {
    const layout = readFileSync(join(process.cwd(), 'src/app/panel/layout.tsx'), 'utf8');
    expect(layout).toMatch(/import \{ RefreshPanelSession \} from '@\/components\/shell\/refresh-session'/);
    expect(layout).toContain('<RefreshPanelSession />');
  });
});
