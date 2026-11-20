import { eq } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { rateLimit, session, user } from '@/db/schema';
import { getMember, insertMember, setMemberActive } from '@/lib/accounts/service';
import { createAuth, DISABLED_AUTH_PATHS, type Auth } from '@/lib/auth';
import type { EmailMessage } from '@/lib/email/drivers';
import { createInviteSender } from '@/lib/invite';
import { syncCatalog } from '@/lib/permissions/service';
import { makeMember } from './helpers/db';
import { createTestDb } from './helpers/db';

const BASE = 'http://localhost:3000';
const emailSpy = vi.hoisted(() => vi.fn(async (msg: unknown) => { void msg; }));
vi.mock('@/lib/email', () => ({ sendEmail: emailSpy }));

let db: Db;
let auth: Auth;
let id: string;
const sent: EmailMessage[] = [];
const send = async (msg: EmailMessage) => { sent.push(msg); };

beforeAll(() => {
  process.env.BETTER_AUTH_URL = BASE;
});

beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
  auth = createAuth(db);
  sent.length = 0;
  emailSpy.mockClear();
  id = await insertMember(db, { name: 'Gaby', email: 'gaby@correo.mx', role: 'coach', permissions: [] }, null);
});

async function setPassword() {
  await createInviteSender({ db, auth, send })('gaby@correo.mx');
  const token = sent[0].text.match(/reset-password\/([A-Za-z0-9]{24})/)![1];
  await auth.api.resetPassword({ body: { token, newPassword: 'gaby-nueva-123' } });
}

function post(path: string, body: unknown = {}) {
  return auth.handler(new Request(`${BASE}/api/auth${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: BASE },
    body: JSON.stringify(body),
  }));
}

describe('último ingreso', () => {
  it('se guarda en la cuenta al entrar y se queda aunque salga o la desactiven', async () => {
    await setPassword();
    const before = Date.now();
    const res = await auth.api.signInEmail({ body: { email: 'gaby@correo.mx', password: 'gaby-nueva-123' } });
    const [u] = await db.select({ last: user.lastSignInAt }).from(user).where(eq(user.id, id));
    expect(u.last).toBeInstanceOf(Date);
    expect(u.last!.getTime()).toBeGreaterThanOrEqual(before - 1000);
    await auth.api.signOut({ headers: new Headers({ Authorization: `Bearer ${res.token}` }) }).catch(() => undefined);
    await db.delete(session).where(eq(session.userId, id));
    await db.update(user).set({ active: false }).where(eq(user.id, id));
    expect((await getMember(db, id))?.lastSignInAt?.getTime()).toBe(u.last!.getTime());
  });
});

describe('cuenta desactivada', () => {
  it('no puede iniciar sesión, y al reactivarla sí', async () => {
    await setPassword();
    await db.update(user).set({ active: false }).where(eq(user.id, id));
    await expect(auth.api.signInEmail({ body: { email: 'gaby@correo.mx', password: 'gaby-nueva-123' } })).rejects.toMatchObject({
      body: { code: 'FAILED_TO_CREATE_SESSION' },
    });
    await db.update(user).set({ active: true }).where(eq(user.id, id));
    const res = await auth.api.signInEmail({ body: { email: 'gaby@correo.mx', password: 'gaby-nueva-123' } });
    expect(res.user.id).toBe(id);
  });

  it('"olvidé mi contraseña" no manda nada a una cuenta desactivada', async () => {
    await setPassword();
    await db.update(user).set({ active: false }).where(eq(user.id, id));
    await auth.api.requestPasswordReset({ body: { email: 'gaby@correo.mx', redirectTo: '/poner-contrasena' } });
    expect(emailSpy).not.toHaveBeenCalled();
  });

  it('"olvidé mi contraseña" sí manda el correo a una cuenta activa', async () => {
    await setPassword();
    await auth.api.requestPasswordReset({ body: { email: 'gaby@correo.mx', redirectTo: '/poner-contrasena' } });
    expect(emailSpy).toHaveBeenCalledTimes(1);
  });
});

describe('enlaces pendientes', () => {
  const tokenOf = (m: EmailMessage) => m.text.match(/reset-password\/([A-Za-z0-9]{24})/)![1];

  it('al desactivar a la persona, su enlace de invitación deja de servir', async () => {
    const duena = await makeMember(db, { name: 'Ximena' });
    await createInviteSender({ db, auth, send })('gaby@correo.mx');
    const token = tokenOf(sent[0]);
    await setMemberActive(db, duena, id, false);
    await expect(auth.api.resetPassword({ body: { token, newPassword: 'gaby-nueva-123' } })).rejects.toThrow();
  });

  it('al reenviar, el enlace anterior deja de servir y el nuevo sí', async () => {
    const sendInvite = createInviteSender({ db, auth, send });
    await sendInvite('gaby@correo.mx');
    await sendInvite('gaby@correo.mx');
    const [first, second] = sent.map(tokenOf);
    expect(first).not.toBe(second);
    await expect(auth.api.resetPassword({ body: { token: first, newPassword: 'gaby-nueva-123' } })).rejects.toThrow();
    await expect(auth.api.resetPassword({ body: { token: second, newPassword: 'gaby-nueva-123' } })).resolves.toBeTruthy();
  });
});

describe('rutas apagadas', () => {
  it.each(DISABLED_AUTH_PATHS)('%s responde 404', async (path) => {
    expect((await post(path)).status).toBe(404);
  });

  it('/sign-up/email se rechaza y no crea a nadie', async () => {
    const res = await post('/sign-up/email', { name: 'Intrusa', email: 'intrusa@correo.mx', password: 'una-clave-larga-1' });
    expect(res.status).toBeGreaterThanOrEqual(400);
    const rows = await db.select().from(user).where(eq(user.email, 'intrusa@correo.mx'));
    expect(rows).toHaveLength(0);
  });
});

describe('salir', () => {
  it('borra también la cookie de "Ver como"', async () => {
    await setPassword();
    const login = await post('/sign-in/email', { email: 'gaby@correo.mx', password: 'gaby-nueva-123' });
    expect(login.status).toBe(200);
    const sessionCookie = login.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
    const res = await auth.handler(new Request(`${BASE}/api/auth/sign-out`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: BASE, Cookie: `${sessionCookie}; luma_ver_como=x.1.y` },
      body: '{}',
    }));
    expect(res.status).toBe(200);
    expect(res.headers.getSetCookie().some((c) => /^luma_ver_como=;/.test(c) && /Max-Age=0/i.test(c))).toBe(true);
  });
});

describe('límite de intentos', () => {
  const tryLogin = (ip: string) =>
    auth.handler(
      new Request(`${BASE}/api/auth/sign-in/email`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: BASE, 'x-real-ip': ip },
        body: JSON.stringify({ email: 'gaby@correo.mx', password: 'mal-mal-mal' }),
      }),
    );

  it('se guarda en la base y es por IP', async () => {
    for (let i = 0; i < 5; i++) await tryLogin('203.0.113.9');
    const rows = await db.select().from(rateLimit);
    expect(rows.some((r) => r.key.startsWith('203.0.113.9|'))).toBe(true);
    expect((await tryLogin('203.0.113.9')).status).toBe(429);
    expect((await tryLogin('203.0.113.10')).status).not.toBe(429);
  });
});

describe('cambiar la contraseña desde Mi cuenta', () => {
  /** Abre una sesión y devuelve las cabeceras con su cookie, como las mandaría el navegador. */
  async function signIn(password = 'gaby-nueva-123') {
    const login = await post('/sign-in/email', { email: 'gaby@correo.mx', password });
    expect(login.status).toBe(200);
    const cookie = login.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
    return new Headers({ Cookie: cookie, Origin: BASE });
  }
  const changedAt = async () => (await db.select({ at: user.passwordChangedAt }).from(user).where(eq(user.id, id)))[0].at;
  const sessionsOf = async () => db.select({ id: session.id }).from(session).where(eq(session.userId, id));

  it('poner la contraseña con el enlace del correo llena la fecha', async () => {
    expect(await changedAt()).toBeNull();
    await setPassword();
    expect(await changedAt()).toBeInstanceOf(Date);
  });

  it('con la contraseña de ahora correcta, la cambia y llena la fecha', async () => {
    await setPassword();
    await db.update(user).set({ passwordChangedAt: null }).where(eq(user.id, id));
    const headers = await signIn();
    const before = Date.now();
    await auth.api.changePassword({ body: { currentPassword: 'gaby-nueva-123', newPassword: 'otra-clave-456', revokeOtherSessions: true }, headers });
    expect((await changedAt())!.getTime()).toBeGreaterThanOrEqual(before - 1000);
    await signIn('otra-clave-456');
  });

  it('con la contraseña de ahora incorrecta, no cambia nada', async () => {
    await setPassword();
    await db.update(user).set({ passwordChangedAt: null }).where(eq(user.id, id));
    const headers = await signIn();
    await expect(
      auth.api.changePassword({ body: { currentPassword: 'no-es-esta-1', newPassword: 'otra-clave-456', revokeOtherSessions: true }, headers }),
    ).rejects.toMatchObject({ body: { code: 'INVALID_PASSWORD' } });
    expect(await changedAt()).toBeNull();
  });

  it('cierra las demás sesiones y la de ahora sigue', async () => {
    await setPassword();
    await signIn(); // otro dispositivo
    const headers = await signIn();
    expect(await sessionsOf()).toHaveLength(2);
    const res = await auth.api.changePassword({
      body: { currentPassword: 'gaby-nueva-123', newPassword: 'otra-clave-456', revokeOtherSessions: true },
      headers,
      returnHeaders: true,
    });
    expect(await sessionsOf()).toHaveLength(1);
    // La cookie nueva sigue sirviendo en este dispositivo.
    const cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
    const now = await auth.api.getSession({ headers: new Headers({ Cookie: cookie }) });
    expect(now?.user.id).toBe(id);
  });

  it('"Cerrar en todos mis dispositivos" cierra todas, también la de ahora', async () => {
    await setPassword();
    await signIn();
    const headers = await signIn();
    await auth.api.revokeSessions({ headers });
    expect(await sessionsOf()).toHaveLength(0);
    expect(await auth.api.getSession({ headers })).toBeNull();
  });

  it('tiene el mismo límite de intentos que entrar', async () => {
    await setPassword();
    const headers = await signIn();
    const attempt = () =>
      auth.handler(
        new Request(`${BASE}/api/auth/change-password`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', origin: BASE, 'x-real-ip': '203.0.113.20', cookie: headers.get('Cookie')! },
          body: JSON.stringify({ currentPassword: 'no-es-esta-1', newPassword: 'otra-clave-456' }),
        }),
      );
    for (let i = 0; i < 5; i++) expect((await attempt()).status).toBe(400);
    expect((await attempt()).status).toBe(429);
  });
});
