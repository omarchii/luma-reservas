import { randomUUID } from 'node:crypto';
import { getSessionCookie } from 'better-auth/cookies';
import { eq } from 'drizzle-orm';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { session, student, studentSession, studentVerification, user } from '@/db/schema';
import { ALUMNA_AUTH_ERRORS, ALUMNA_AUTH_PATH, ALUMNA_COOKIE_PREFIX, createAlumnaAuth, fixedCode, type AlumnaAuth } from '@/lib/alumna-auth';
import { CODES_PER_EMAIL } from '@/lib/alumna/code-limit';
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

/** Cada petición con su IP (el límite de Better Auth es por IP), salvo que la prueba fije una. */
function post(path: string, body: unknown, opts: { cookie?: string } = {}) {
  n += 1;
  return auth.handler(
    new Request(`${BASE}${ALUMNA_AUTH_PATH}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: BASE, 'x-real-ip': `10.1.${Math.floor(n / 250)}.${(n % 250) + 1}`, ...(opts.cookie ? { cookie: opts.cookie } : {}) },
      body: JSON.stringify(body),
    }),
  );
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

  it('el código vale 10 minutos y se guarda con hash', async () => {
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

  it('si el correo no sale, queda en el registro del servidor sin el correo de la alumna ni el código', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    // El error del proveedor puede traer el cuerpo de su respuesta, con el correo: tampoco se escribe.
    emailSpy.mockRejectedValueOnce(new Error('rechazado para sofia@prueba.mx'));
    const res = await post('/email-otp/send-verification-otp', { email: 'sofia@prueba.mx', type: 'sign-in' });
    expect(res.status).toBe(200);
    expect(log).toHaveBeenCalled();
    const logged = JSON.stringify(log.mock.calls);
    expect(logged).not.toContain('sofia@prueba.mx');
    expect(logged).not.toContain(lastCode());
    log.mockRestore();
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
});

describe('aparte de las cuentas del equipo', () => {
  it('una coach que toma clases tiene dos cuentas con el mismo correo', async () => {
    await db.insert(user).values({ id: randomUUID(), name: 'Gaby', email: 'gaby@correo.mx', role: 'coach', emailVerified: true });
    await enter('gaby@correo.mx');
    expect(await db.select().from(student)).toHaveLength(1);
    expect(await db.select().from(user)).toHaveLength(1);
    expect(await db.select().from(session)).toHaveLength(0);
  });

  it('no hay contraseñas', async () => {
    expect((await post('/sign-in/email', { email: 'sofia@prueba.mx', password: 'una-contrasena' })).status).toBe(404);
    expect((await post('/sign-up/email', { email: 'sofia@prueba.mx', password: 'una-contrasena', name: 'Sofía' })).status).toBe(404);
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
  });
});
