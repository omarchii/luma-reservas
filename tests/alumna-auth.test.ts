import { randomUUID } from 'node:crypto';
import { inspect } from 'node:util';
import { getSessionCookie } from 'better-auth/cookies';
import { handleOAuthUserInfo } from 'better-auth/oauth2';
import { eq } from 'drizzle-orm';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { session, student, studentAccount, studentSession, studentVerification, user } from '@/db/schema';
import {
  ALUMNA_AUTH_ERRORS,
  ALUMNA_AUTH_PATH,
  ALUMNA_COOKIE_PREFIX,
  DISABLED_ALUMNA_AUTH_PATHS,
  NAME_MAX,
  OTP_PER_MINUTE,
  OTP_PER_MINUTE_PRUEBAS,
  codesPerIp,
  createAlumnaAuth,
  fixedCode,
  otpPerMinute,
  type AlumnaAuth,
} from '@/lib/alumna-auth';
import { createAuth } from '@/lib/auth';
import { CODES_PER_EMAIL, CODES_PER_IP, CODES_PER_IP_PRUEBAS } from '@/lib/alumna/code-limit';
import { createTestDb } from './helpers/db';

const BASE = 'http://reservas.localhost:3000';
const emailSpy = vi.hoisted(() => vi.fn(async (msg: { to: string; subject: string; text: string }) => { void msg; }));
vi.mock('@/lib/email', () => ({ sendEmail: emailSpy }));

let db: Db;
let auth: AlumnaAuth;
let n = 0;

beforeAll(() => {
  process.env.ALUMNA_HOST = 'reservas.localhost:3000';
});

beforeEach(async () => {
  db = await createTestDb();
  auth = createAlumnaAuth(db);
  emailSpy.mockClear();
});

afterEach(() => {
  delete process.env.GOOGLE_CLIENT_ID;
  delete process.env.GOOGLE_CLIENT_SECRET;
  delete process.env.ALUMNA_CODIGO_FIJO;
});

/** Cada petición con su IP (el límite de Better Auth es por IP). */
function send(method: 'GET' | 'POST', path: string, body?: unknown, opts: { cookie?: string } = {}) {
  n += 1;
  return auth.handler(
    new Request(`${BASE}${ALUMNA_AUTH_PATH}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', Origin: BASE, 'x-real-ip': `10.1.${Math.floor(n / 250)}.${(n % 250) + 1}`, ...(opts.cookie ? { cookie: opts.cookie } : {}) },
      ...(method === 'POST' ? { body: JSON.stringify(body ?? {}) } : {}),
    }),
  );
}
const post = (path: string, body: unknown, opts: { cookie?: string } = {}) => send('POST', path, body, opts);
/** Todo lo que se escribió en la consola, con el mensaje y la pila de cada error (JSON.stringify de un Error da «{}»). */
function consoleSpies() {
  const spies = (['error', 'warn', 'log', 'info'] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => undefined));
  return {
    text: () => spies.flatMap((s) => s.mock.calls.flat()).map((a) => inspect(a, { depth: 5 })).join('\n'),
    restore: () => spies.forEach((s) => s.mockRestore()),
  };
}
const lastCode = () => emailSpy.mock.calls.at(-1)![0].text.match(/\b\d{6}\b/)![0];
const codeOf = async (res: Response) => ((await res.json()) as { code?: string }).code;
const cookieOf = (res: Response) => res.headers.get('set-cookie')!.split(';')[0];

async function askCode(email: string) {
  const res = await post('/email-otp/send-verification-otp', { email, type: 'sign-in' });
  expect(res.status).toBe(200);
  return lastCode();
}
async function enter(email: string) {
  const res = await post('/sign-in/email-otp', { email, otp: await askCode(email) });
  expect(res.status).toBe(200);
  return res;
}

describe('entrar con un código', () => {
  it('manda 6 números al correo y con ellos queda creada la cuenta', async () => {
    const code = await askCode('Sofia@Prueba.mx');
    expect(code).toMatch(/^\d{6}$/);
    expect(emailSpy.mock.calls.at(-1)![0].to).toBe('sofia@prueba.mx');

    const res = await post('/sign-in/email-otp', { email: 'sofia@prueba.mx', otp: code });

    expect(res.status).toBe(200);
    const [s] = await db.select().from(student);
    expect(s).toMatchObject({ email: 'sofia@prueba.mx', emailVerified: true, name: '', lastName: '', active: true });
  });

  it('la segunda vez entra a la misma cuenta', async () => {
    await enter('sofia@prueba.mx');
    await enter('sofia@prueba.mx');
    expect(await db.select().from(student)).toHaveLength(1);
    expect(await db.select().from(studentSession)).toHaveLength(2);
  });

  it('un código equivocado no entra; al cuarto intento el código deja de servir', async () => {
    const code = await askCode('sofia@prueba.mx');
    const wrong = code === '111111' ? '222222' : '111111';
    for (let i = 0; i < 3; i++) expect(await codeOf(await post('/sign-in/email-otp', { email: 'sofia@prueba.mx', otp: wrong }))).toBe('INVALID_OTP');
    expect(await codeOf(await post('/sign-in/email-otp', { email: 'sofia@prueba.mx', otp: wrong }))).toBe('TOO_MANY_ATTEMPTS');
    expect(await codeOf(await post('/sign-in/email-otp', { email: 'sofia@prueba.mx', otp: code }))).toBe('INVALID_OTP');
    expect(await db.select().from(studentSession)).toHaveLength(0);
  });

  it('un código vencido no entra', async () => {
    const code = await askCode('sofia@prueba.mx');
    await db.update(studentVerification).set({ expiresAt: new Date(Date.now() - 60_000) });
    expect(await codeOf(await post('/sign-in/email-otp', { email: 'sofia@prueba.mx', otp: code }))).toBe('OTP_EXPIRED');
  });

  it('el código vale 10 minutos y no se guarda en claro', async () => {
    const before = Date.now();
    const code = await askCode('sofia@prueba.mx');
    const [v] = await db.select().from(studentVerification);
    expect(v.value).not.toContain(code);
    const minutes = (v.expiresAt.getTime() - before) / 60_000;
    expect(minutes).toBeGreaterThan(9.9);
    expect(minutes).toBeLessThan(10.1);
  });

  it('al sexto código para el mismo correo, pide esperar', async () => {
    for (let i = 0; i < CODES_PER_EMAIL; i++) await askCode('sofia@prueba.mx');
    const res = await post('/email-otp/send-verification-otp', { email: 'sofia@prueba.mx', type: 'sign-in' });
    expect(res.status).toBe(429);
    expect(await codeOf(res)).toBe(ALUMNA_AUTH_ERRORS.tooManyCodes);
    expect(emailSpy).toHaveBeenCalledTimes(CODES_PER_EMAIL);
  });

  it('si el correo no sale, nada del registro del servidor trae el correo de la alumna ni el código', async () => {
    const out = consoleSpies();
    // El error del proveedor puede traer el cuerpo de su respuesta, con el correo: tampoco se escribe.
    emailSpy.mockRejectedValueOnce(new Error('rechazado para sofia@prueba.mx'));
    const res = await post('/email-otp/send-verification-otp', { email: 'sofia@prueba.mx', type: 'sign-in' });
    expect(res.status).toBe(200);
    const logged = out.text();
    out.restore();
    expect(logged).toContain('no salió el código');
    expect(logged).not.toContain('sofia@prueba.mx');
    expect(logged).not.toContain(lastCode());
  });

  it('solo pide códigos para entrar: otro tipo responde 400 y no gasta el cupo', async () => {
    const res = await post('/email-otp/send-verification-otp', { email: 'sofia@prueba.mx', type: 'email-verification' });
    expect(res.status).toBe(400);
    expect(emailSpy).not.toHaveBeenCalled();
    for (let i = 0; i < CODES_PER_EMAIL; i++) await askCode('sofia@prueba.mx');
  });

  it('la cuenta nueva no toma la foto que mande quien entra y el nombre tiene tope', async () => {
    const withImage = await post('/sign-in/email-otp', { email: 'sofia@prueba.mx', otp: await askCode('sofia@prueba.mx'), image: 'https://malo.example/x.png' });
    expect(withImage.status).toBe(400);
    const longName = await post('/sign-in/email-otp', { email: 'sofia@prueba.mx', otp: await askCode('sofia@prueba.mx'), name: 'a'.repeat(NAME_MAX + 1) });
    expect(longName.status).toBe(400);
    expect(await db.select().from(student)).toHaveLength(0);
    const ok = await post('/sign-in/email-otp', { email: 'sofia@prueba.mx', otp: await askCode('sofia@prueba.mx'), name: 'Sofía' });
    expect(ok.status).toBe(200);
    const [s] = await db.select().from(student);
    expect(s).toMatchObject({ name: 'Sofía', image: null });
  });

  it('una alumna que dio de alta el equipo (sin verificar) entra con su código y queda verificada', async () => {
    const { nuevoIdAlumna } = await import('@/lib/equipo/alumna-datos');
    const id = nuevoIdAlumna();
    await db.insert(student).values({ id, name: 'Lucía', lastName: 'Gómez', email: 'lucia@correo.mx', phone: '+52 998 111 5530', emailVerified: false });
    await enter('lucia@correo.mx'); // falla si no entra
    const [s] = await db.select().from(student).where(eq(student.id, id));
    expect(s.emailVerified).toBe(true);
    // No se creó otra alumna con el mismo correo.
    expect(await db.select().from(student).where(eq(student.email, 'lucia@correo.mx'))).toHaveLength(1);
  });
});

describe('la sesión', () => {
  it('su cookie tiene otro nombre: el panel no la toma por la del equipo', async () => {
    const cookie = cookieOf(await enter('sofia@prueba.mx'));
    expect(cookie.startsWith(`${ALUMNA_COOKIE_PREFIX}.session_token=`)).toBe(true);
    const request = new Request(BASE, { headers: { cookie } });
    expect(getSessionCookie(request)).toBeNull();
    expect(getSessionCookie(request, { cookiePrefix: ALUMNA_COOKIE_PREFIX })).toBeTruthy();
  });

  it('dura 90 días', async () => {
    const cookie = cookieOf(await enter('sofia@prueba.mx'));
    const [ses] = await db.select().from(studentSession);
    expect(Math.round((ses.expiresAt.getTime() - Date.now()) / 86_400_000)).toBe(90);
    const got = await auth.api.getSession({ headers: new Headers({ cookie }) });
    expect(got?.user.email).toBe('sofia@prueba.mx');
  });

  it('«Cerrar sesión» cierra la de ese aparato y «en todos mis dispositivos», todas', async () => {
    const phone = cookieOf(await enter('sofia@prueba.mx'));
    const laptop = cookieOf(await enter('sofia@prueba.mx'));
    expect((await post('/sign-out', {}, { cookie: phone })).status).toBe(200);
    expect(await db.select().from(studentSession)).toHaveLength(1);
    await enter('sofia@prueba.mx');
    expect((await post('/revoke-sessions', {}, { cookie: laptop })).status).toBe(200);
    expect(await db.select().from(studentSession)).toHaveLength(0);
  });
});

describe('cuenta desactivada', () => {
  it('no recibe código ni entra', async () => {
    await enter('sofia@prueba.mx');
    const code = await askCode('sofia@prueba.mx');
    await db.update(student).set({ active: false }).where(eq(student.email, 'sofia@prueba.mx'));
    emailSpy.mockClear();

    const asked = await post('/email-otp/send-verification-otp', { email: 'sofia@prueba.mx', type: 'sign-in' });
    expect(asked.status).toBe(403);
    expect(await codeOf(asked)).toBe(ALUMNA_AUTH_ERRORS.inactive);
    expect(emailSpy).not.toHaveBeenCalled();

    const entered = await post('/sign-in/email-otp', { email: 'sofia@prueba.mx', otp: code });
    expect(await codeOf(entered)).toBe(ALUMNA_AUTH_ERRORS.inactive);
    expect(await db.select().from(studentSession)).toHaveLength(1);
  });

  it('por ninguna vía abre sesión: la red de seguridad rechaza crearla con el error de cuenta en pausa', async () => {
    await enter('sofia@prueba.mx');
    await db.delete(studentSession);
    const [s] = await db.update(student).set({ active: false }).where(eq(student.email, 'sofia@prueba.mx')).returning();
    const { internalAdapter } = await auth.$context;

    await expect(internalAdapter.createSession(s.id)).rejects.toMatchObject({ body: { code: ALUMNA_AUTH_ERRORS.inactive } });
    expect(await db.select().from(studentSession)).toHaveLength(0);
  });
});

describe('aparte de las cuentas del equipo', () => {
  it('una coach que toma clases tiene dos cuentas con el mismo correo', async () => {
    await db.insert(user).values({ id: randomUUID(), name: 'Gaby', email: 'gaby@correo.mx', role: 'coach', emailVerified: true });
    await enter('gaby@correo.mx');
    expect(await db.select().from(student)).toHaveLength(1);
    expect(await db.select().from(user)).toHaveLength(1);
    expect(await db.select().from(session)).toHaveLength(0);
  });

  it('la sesión de una alumna no vale en el panel, ni la del panel en la app de la alumna', async () => {
    const cookie = cookieOf(await enter('sofia@prueba.mx'));
    const signed = cookie.slice(cookie.indexOf('=') + 1);
    const team = createAuth(db);
    expect(await team.api.getSession({ headers: new Headers({ cookie }) })).toBeNull();
    // Misma firma (las dos usan BETTER_AUTH_SECRET), pero su sesión vive en otra tabla.
    expect(await team.api.getSession({ headers: new Headers({ cookie: `better-auth.session_token=${signed}` }) })).toBeNull();

    // Al revés: la misma sesión, ahora solo en la tabla del equipo.
    const [ses] = await db.select().from(studentSession);
    await db.delete(studentSession);
    const coach = randomUUID();
    await db.insert(user).values({ id: coach, name: 'Gaby', email: 'gaby@correo.mx', role: 'coach', emailVerified: true });
    await db.insert(session).values({ id: randomUUID(), token: ses.token, userId: coach, expiresAt: ses.expiresAt });
    expect((await team.api.getSession({ headers: new Headers({ cookie: `better-auth.session_token=${signed}` }) }))?.user.id).toBe(coach);
    expect(await auth.api.getSession({ headers: new Headers({ cookie }) })).toBeNull();
  });

  it('las rutas apagadas responden 404', async () => {
    for (const path of DISABLED_ALUMNA_AUTH_PATHS) {
      expect((await send('POST', path, {})).status, `POST ${path}`).toBe(404);
      expect((await send('GET', path)).status, `GET ${path}`).toBe(404);
    }
  });

  it('no se crea cuenta con contraseña', async () => {
    expect((await post('/sign-up/email', { email: 'sofia@prueba.mx', password: 'una-contrasena', name: 'Sofía' })).status).toBe(404);
    // Entrar con contraseña ya existe: con un correo sin cuenta responde «no coinciden», no 404.
    expect((await post('/sign-in/email', { email: 'sofia@prueba.mx', password: 'una-contrasena' })).status).toBe(401);
  });

  it('lo de la contraseña que sigue cerrado por HTTP (spec, §4)', () => {
    expect(DISABLED_ALUMNA_AUTH_PATHS).not.toContain('/sign-in/email');
    expect(DISABLED_ALUMNA_AUTH_PATHS).toEqual(
      expect.arrayContaining([
        '/sign-up/email', '/request-password-reset', '/reset-password', '/change-password', '/set-password', '/verify-password',
        '/email-otp/request-password-reset', '/email-otp/reset-password', '/forget-password/email-otp', '/email-otp/check-verification-otp',
      ]),
    );
  });
});

describe('Google', () => {
  it('sin sus variables no existe', async () => {
    const res = await post('/sign-in/social', { provider: 'google', callbackURL: '/entrar' });
    expect(res.status).toBe(404);
  });

  it('con sus variables manda a Google y regresa a la dirección de la alumna', async () => {
    process.env.GOOGLE_CLIENT_ID = 'id-de-prueba';
    process.env.GOOGLE_CLIENT_SECRET = 'secreto-de-prueba';
    auth = createAlumnaAuth(db);
    const res = await post('/sign-in/social', { provider: 'google', callbackURL: '/entrar' });
    expect(res.status).toBe(200);
    const { url } = (await res.json()) as { url: string };
    expect(url).toContain('accounts.google.com');
    expect(new URL(url).searchParams.get('redirect_uri')).toBe(`${BASE}${ALUMNA_AUTH_PATH}/callback/google`);
  });

  it('si Google rechaza el código, el registro dice por qué y nada más', async () => {
    const out = consoleSpies();
    // Así lo anota Better Auth: la respuesta de Google es un objeto, no un Error.
    (await auth.$context).logger.error('Failed to validate authorization code', {
      error: 'invalid_grant',
      error_description: 'Malformed auth code.',
      status: 400,
      id_token: 'token-secreto',
      email: 'sofia@prueba.mx',
    });
    const logged = out.text();
    out.restore();
    expect(logged).toContain('invalid_grant');
    expect(logged).toContain('Malformed auth code.');
    expect(logged).not.toContain('token-secreto');
    expect(logged).not.toContain('sofia@prueba.mx');
  });
});

describe('Google con un correo sin verificar', () => {
  type OAuthCtx = Parameters<typeof handleOAuthUserInfo>[0];
  /** Lo que hace la vuelta de Google con el perfil, sin red: la librería lo expone aparte. */
  async function fromGoogle(email: string, emailVerified: boolean) {
    const c = { context: await auth.$context, request: new Request(BASE), headers: new Headers() } as unknown as OAuthCtx;
    const id = `g-${email}-${emailVerified}`;
    return handleOAuthUserInfo(c, { userInfo: { id, email, emailVerified, name: 'Sofía Prueba', image: null }, account: { providerId: 'google', accountId: id } });
  }

  beforeEach(() => {
    process.env.GOOGLE_CLIENT_ID = 'id-de-prueba';
    process.env.GOOGLE_CLIENT_SECRET = 'secreto-de-prueba';
    auth = createAlumnaAuth(db);
  });

  it('no entra a la cuenta de una alumna que ya existe', async () => {
    await enter('sofia@prueba.mx');
    const res = await fromGoogle('sofia@prueba.mx', false);
    expect(res.error).toBeTruthy();
    expect(res.data).toBeNull();
    expect(await db.select().from(studentAccount)).toHaveLength(0);
    expect(await db.select().from(studentSession)).toHaveLength(1);
  });

  it('con el correo verificado, sí es la misma cuenta', async () => {
    await enter('sofia@prueba.mx');
    const res = await fromGoogle('sofia@prueba.mx', true);
    expect(res.error).toBeNull();
    expect(await db.select().from(student)).toHaveLength(1);
    expect(await db.select().from(studentAccount)).toHaveLength(1);
  });

  it('una cuenta nueva no abre sesión ni queda creada (nadie aparta un correo ajeno)', async () => {
    const res = await fromGoogle('nueva@prueba.mx', false);
    expect(res.data).toBeNull();
    expect(await db.select().from(studentSession)).toHaveLength(0);
    expect(await db.select().from(student)).toHaveLength(0);
    expect(await db.select().from(studentAccount)).toHaveLength(0);
  });
});

describe('Google con una cuenta en pausa', () => {
  const ERROR_URL = '/entrar?volver=%2Fmis-clases';
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');

  /**
   * La vuelta de Google de punta a punta, por la ruta de verdad (/callback/google), sin red: solo se cambia el canje
   * del código, que le daría a Google, por un id_token sin firmar con el perfil (Better Auth lo decodifica sin
   * revisar la firma: la confianza viene del canje con el secreto). El estado y su cookie son los de /sign-in/social.
   */
  async function backFromGoogle(email: string, query: Record<string, string> = { code: 'codigo-de-google' }) {
    process.env.GOOGLE_CLIENT_ID = 'id-de-prueba';
    process.env.GOOGLE_CLIENT_SECRET = 'secreto-de-prueba';
    auth = createAlumnaAuth(db);
    const ctx = await auth.$context;
    const google = ctx.socialProviders.find((p) => p.id === 'google')!;
    const idToken = `${b64({ alg: 'none' })}.${b64({ sub: `g-${email}`, email, email_verified: true, name: 'Sofía Prueba' })}.`;
    google.validateAuthorizationCode = async () => ({ accessToken: 'acceso', idToken });

    const started = await post('/sign-in/social', { provider: 'google', callbackURL: '/entrar?volver=%2Fmis-clases', errorCallbackURL: ERROR_URL });
    expect(started.status).toBe(200);
    const state = new URL(((await started.json()) as { url: string }).url).searchParams.get('state')!;
    const cookie = started.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
    n += 1;
    const res = await auth.handler(
      new Request(`${BASE}${ALUMNA_AUTH_PATH}/callback/google?${new URLSearchParams({ state, ...query })}`, {
        headers: { cookie, 'x-real-ip': `10.2.0.${n % 250}` },
      }),
    );
    const to = new URL(res.headers.get('location')!, BASE);
    const sessionCookie = res.headers.getSetCookie().find((c) => c.startsWith(`${ALUMNA_COOKIE_PREFIX}.session_token=`) && !/=;|Max-Age=0/i.test(c));
    return { status: res.status, to, sessionCookie };
  }

  it('regresa a Entrar con el error de cuenta en pausa, sin sesión ni cookie', async () => {
    await enter('sofia@prueba.mx');
    await db.delete(studentSession);
    await db.update(student).set({ active: false }).where(eq(student.email, 'sofia@prueba.mx'));

    const back = await backFromGoogle('sofia@prueba.mx');

    expect(back.status).toBe(302);
    expect(back.to.pathname).toBe('/entrar');
    expect(back.to.searchParams.get('volver')).toBe('/mis-clases');
    expect(back.to.searchParams.get('error')).toBe(ALUMNA_AUTH_ERRORS.inactive);
    expect(back.sessionCookie).toBeUndefined();
    expect(await db.select().from(studentSession)).toHaveLength(0);
  });

  it('una cuenta activa entra como antes', async () => {
    await enter('sofia@prueba.mx');
    await db.delete(studentSession);

    const back = await backFromGoogle('sofia@prueba.mx');

    expect(back.status).toBe(302);
    expect(back.to.searchParams.get('error')).toBeNull();
    expect(back.to.pathname).toBe('/entrar');
    expect(back.sessionCookie).toBeDefined();
    expect(await db.select().from(studentSession)).toHaveLength(1);
  });

  it('cualquier otro tropiezo con Google regresa con su propio error, no con el de pausa', async () => {
    const denied = await backFromGoogle('sofia@prueba.mx', { error: 'access_denied' });
    expect(denied.to.pathname).toBe('/entrar');
    expect(denied.to.searchParams.get('error')).toBe('access_denied');

    const noCode = await backFromGoogle('sofia@prueba.mx', {});
    expect(noCode.to.searchParams.get('error')).toBeTruthy();
    expect(noCode.to.searchParams.get('error')).not.toBe(ALUMNA_AUTH_ERRORS.inactive);
    expect(await db.select().from(studentSession)).toHaveLength(0);
  });
});

describe('código fijo para las pruebas de navegador', () => {
  it('fuera de producción, el código es el de ALUMNA_CODIGO_FIJO', async () => {
    process.env.ALUMNA_CODIGO_FIJO = '482917';
    auth = createAlumnaAuth(db);
    expect(await askCode('sofia@prueba.mx')).toBe('482917');
  });

  it('en producción se ignora', () => {
    expect(fixedCode({ NODE_ENV: 'production', ALUMNA_CODIGO_FIJO: '482917' })).toBeUndefined();
    expect(fixedCode({ NODE_ENV: 'test', ALUMNA_CODIGO_FIJO: 'abc' })).toBeUndefined();
    expect(fixedCode({ NODE_ENV: 'test', ALUMNA_CODIGO_FIJO: '482917' })).toBe('482917');
    // Fuera de una dirección local tampoco, aunque NODE_ENV no diga producción.
    expect(fixedCode({ NODE_ENV: 'staging', ALUMNA_HOST: 'reservas.lumapilates.mx', ALUMNA_CODIGO_FIJO: '482917' })).toBeUndefined();
    expect(fixedCode({ NODE_ENV: 'staging', ALUMNA_HOST: 'reservas.localhost:3100', ALUMNA_CODIGO_FIJO: '482917' })).toBe('482917');
  });

  it('el límite de códigos por IP sube a 200 solo cuando vale el código fijo', () => {
    // Sin código fijo, o donde se ignora (producción, código mal escrito, dirección no local), sigue en 20.
    expect(codesPerIp({ NODE_ENV: 'test' })).toBe(CODES_PER_IP);
    expect(codesPerIp({ NODE_ENV: 'production', ALUMNA_CODIGO_FIJO: '482917' })).toBe(CODES_PER_IP);
    expect(codesPerIp({ NODE_ENV: 'production', ALUMNA_HOST: 'reservas.localhost:3100', ALUMNA_CODIGO_FIJO: '482917' })).toBe(CODES_PER_IP);
    expect(codesPerIp({ NODE_ENV: 'test', ALUMNA_CODIGO_FIJO: 'abc' })).toBe(CODES_PER_IP);
    expect(codesPerIp({ NODE_ENV: 'staging', ALUMNA_HOST: 'reservas.lumapilates.mx', ALUMNA_CODIGO_FIJO: '482917' })).toBe(CODES_PER_IP);
    expect(CODES_PER_IP).toBe(20);
    // Con el código fijo de las pruebas de navegador, en una dirección local.
    expect(codesPerIp({ NODE_ENV: 'test', ALUMNA_HOST: 'reservas.localhost:3100', ALUMNA_CODIGO_FIJO: '482917' })).toBe(CODES_PER_IP_PRUEBAS);
  });

  it('el de peticiones por minuto al pedir código y al entrar, también', () => {
    expect(otpPerMinute({ NODE_ENV: 'test' })).toBe(OTP_PER_MINUTE);
    expect(otpPerMinute({ NODE_ENV: 'production', ALUMNA_HOST: 'reservas.localhost:3100', ALUMNA_CODIGO_FIJO: '482917' })).toBe(OTP_PER_MINUTE);
    expect(otpPerMinute({ NODE_ENV: 'test', ALUMNA_CODIGO_FIJO: 'abc' })).toBe(OTP_PER_MINUTE);
    expect(otpPerMinute({ NODE_ENV: 'staging', ALUMNA_HOST: 'reservas.lumapilates.mx', ALUMNA_CODIGO_FIJO: '482917' })).toBe(OTP_PER_MINUTE);
    expect(OTP_PER_MINUTE).toBe(20);
    expect(otpPerMinute({ NODE_ENV: 'test', ALUMNA_HOST: 'reservas.localhost:3100', ALUMNA_CODIGO_FIJO: '482917' })).toBe(OTP_PER_MINUTE_PRUEBAS);
  });

  describe('desde una sola IP', () => {
    // El límite del plugin (20 por minuto y por IP) se cruzaría antes: el pedido 21 va un minuto después.
    // El de códigos (src/lib/alumna/code-limit.ts) cuenta 15 minutos.
    const fromOneIp = (email: string) =>
      auth.handler(
        new Request(`${BASE}${ALUMNA_AUTH_PATH}/email-otp/send-verification-otp`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Origin: BASE, 'x-real-ip': '10.9.9.9' },
          body: JSON.stringify({ email, type: 'sign-in' }),
        }),
      );
    async function askTwentyOneCodes({ sameMinute = false } = {}) {
      for (let i = 0; i < CODES_PER_IP; i++) expect((await fromOneIp(`alumna${i}@prueba.mx`)).status).toBe(200);
      if (!sameMinute) vi.setSystemTime(Date.now() + 61_000);
      return fromOneIp('una-mas@prueba.mx');
    }
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'] });
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it('sin código fijo, no pasa de 20 códigos', async () => {
      const res = await askTwentyOneCodes();
      expect(res.status).toBe(429);
      expect(await codeOf(res)).toBe(ALUMNA_AUTH_ERRORS.tooManyCodes);
    });

    it('con el código fijo de las pruebas, sí', async () => {
      process.env.ALUMNA_CODIGO_FIJO = '482917';
      auth = createAlumnaAuth(db);
      expect((await askTwentyOneCodes()).status).toBe(200);
    });

    it('sin código fijo, Better Auth corta el pedido 21 del mismo minuto', async () => {
      const res = await askTwentyOneCodes({ sameMinute: true });
      expect(res.status).toBe(429);
      expect(await codeOf(res)).not.toBe(ALUMNA_AUTH_ERRORS.tooManyCodes);
    });

    it('con el código fijo de las pruebas, ese tampoco', async () => {
      process.env.ALUMNA_CODIGO_FIJO = '482917';
      auth = createAlumnaAuth(db);
      expect((await askTwentyOneCodes({ sameMinute: true })).status).toBe(200);
    });

    // Entrar es otra ruta con su propio límite por minuto: la que daba 429 en las pruebas de navegador.
    const signInFromOneIp = (email: string, otp: string) =>
      auth.handler(
        new Request(`${BASE}${ALUMNA_AUTH_PATH}/sign-in/email-otp`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Origin: BASE, 'x-real-ip': '10.9.9.9' },
          body: JSON.stringify({ email, otp }),
        }),
      );
    /** 20 entradas con un código que no sirve (cada una con su correo) y la 21 con el código que llegó. */
    async function enterTwentyOneTimes() {
      for (let i = 0; i < OTP_PER_MINUTE; i++) expect((await signInFromOneIp(`alumna${i}@prueba.mx`, '000000')).status).not.toBe(429);
      expect((await fromOneIp('sofia@prueba.mx')).status).toBe(200);
      return signInFromOneIp('sofia@prueba.mx', lastCode());
    }

    it('sin código fijo, Better Auth corta la entrada 21 del mismo minuto', async () => {
      expect((await enterTwentyOneTimes()).status).toBe(429);
    });

    it('con el código fijo de las pruebas, la entrada 21 pasa', async () => {
      process.env.ALUMNA_CODIGO_FIJO = '482917';
      auth = createAlumnaAuth(db);
      expect((await enterTwentyOneTimes()).status).toBe(200);
    });
  });
});

describe('cambiar el correo (desde el servidor)', () => {
  const NUEVO = 'sofia.nueva@prueba.mx';

  it('el código llega al correo nuevo; hasta confirmarlo sigue el de antes, y con él cambia', async () => {
    const headers = new Headers({ cookie: cookieOf(await enter('sofia@prueba.mx')) });
    await auth.api.requestEmailChangeEmailOTP({ body: { newEmail: NUEVO }, headers });
    const sent = emailSpy.mock.calls.at(-1)![0];
    expect(sent.to).toBe(NUEVO);
    expect(sent.subject).toMatch(/^\d{6} es tu código para cambiar tu correo$/);
    expect((await db.select().from(student))[0].email).toBe('sofia@prueba.mx');

    await auth.api.changeEmailEmailOTP({ body: { newEmail: NUEVO, otp: lastCode() }, headers });
    expect((await db.select().from(student))[0]).toMatchObject({ email: NUEVO, emailVerified: true });
    // Con el correo nuevo entra a la misma cuenta.
    await enter(NUEVO);
    expect(await db.select().from(student)).toHaveLength(1);
  });

  it('por fuera, sus rutas siguen respondiendo 404', async () => {
    const cookie = cookieOf(await enter('sofia@prueba.mx'));
    expect((await post('/email-otp/request-email-change', { newEmail: NUEVO }, { cookie })).status).toBe(404);
    expect((await post('/email-otp/change-email', { newEmail: NUEVO, otp: '123456' }, { cookie })).status).toBe(404);
    expect(DISABLED_ALUMNA_AUTH_PATHS).toEqual(expect.arrayContaining(['/email-otp/request-email-change', '/email-otp/change-email', '/change-email']));
  });

  it('a un correo que ya tiene cuenta no le manda código, y responde igual', async () => {
    await enter(NUEVO);
    const headers = new Headers({ cookie: cookieOf(await enter('sofia@prueba.mx')) });
    emailSpy.mockClear();
    await expect(auth.api.requestEmailChangeEmailOTP({ body: { newEmail: NUEVO }, headers })).resolves.toMatchObject({ success: true });
    expect(emailSpy).not.toHaveBeenCalled();
  });

  it('sin sesión no se puede', async () => {
    await expect(auth.api.requestEmailChangeEmailOTP({ body: { newEmail: NUEVO }, headers: new Headers() })).rejects.toMatchObject({ statusCode: 401 });
  });

  it('en producción los códigos salen en segundo plano; en pruebas se esperan', () => {
    expect(auth.options.advanced?.backgroundTasks).toBeUndefined();
    vi.stubEnv('NODE_ENV', 'production');
    try {
      expect(typeof createAlumnaAuth(db).options.advanced?.backgroundTasks?.handler).toBe('function');
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
