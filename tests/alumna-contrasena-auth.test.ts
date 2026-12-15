import { eq } from 'drizzle-orm';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { student, studentAccount, studentVerification } from '@/db/schema';
import { ALUMNA_AUTH_ERRORS, ALUMNA_AUTH_PATH, createAlumnaAuth, type AlumnaAuth } from '@/lib/alumna-auth';
import { paseId } from '@/lib/alumna/contrasena-base';
import { createTestDb } from './helpers/db';

// El arranque es el de tests/alumna-auth.test.ts, con la IP a la mano en cada petición.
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

type Opts = { cookie?: string; ip?: string };

/** Cada petición con su IP (el límite de Better Auth es por IP), salvo que la prueba diga cuál. */
function send(method: 'GET' | 'POST', path: string, body?: unknown, opts: Opts = {}) {
  n += 1;
  return auth.handler(
    new Request(`${BASE}${ALUMNA_AUTH_PATH}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        Origin: BASE,
        'x-real-ip': opts.ip ?? `10.1.${Math.floor(n / 250)}.${(n % 250) + 1}`,
        ...(opts.cookie ? { cookie: opts.cookie } : {}),
      },
      ...(method === 'POST' ? { body: JSON.stringify(body ?? {}) } : {}),
    }),
  );
}
const post = (path: string, body: unknown, opts: Opts = {}) => send('POST', path, body, opts);
const lastCode = () => emailSpy.mock.calls.at(-1)![0].text.match(/\b\d{6}\b/)![0];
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

/** Una alumna con contraseña, como si la hubiera creado (hash con el hasheador de Better Auth). */
async function conContrasena(email: string, password: string) {
  await enter(email); // nace por código
  const [s] = await db.select({ id: student.id }).from(student).where(eq(student.email, email));
  const hash = await (await auth.$context).password.hash(password);
  await db.insert(studentAccount).values({ id: `cred-${s.id}`, accountId: s.id, providerId: 'credential', userId: s.id, password: hash });
  return s.id;
}
const entrarCon = (email: string, password: string, ip?: string) => post('/sign-in/email', { email, password }, { ip });
const codigoDe = async (res: Response) => ((await res.json()) as { code?: string }).code;

describe('entrar con contraseña', () => {
  it('bien: abre sesión y no deja pase', async () => {
    const id = await conContrasena('sofia@prueba.mx', 'Reformer2026');
    const res = await entrarCon('sofia@prueba.mx', 'Reformer2026');
    expect(res.status).toBe(200);
    const s = await auth.api.getSession({ headers: new Headers({ cookie: cookieOf(res) }) });
    expect(s?.user.id).toBe(id);
    expect(await db.select().from(studentVerification).where(eq(studentVerification.identifier, paseId(s!.session.id)))).toEqual([]);
  });

  it('contraseña mal, correo sin cuenta y cuenta sin contraseña: la misma respuesta', async () => {
    await conContrasena('sofia@prueba.mx', 'Reformer2026');
    await enter('sincontra@prueba.mx');
    for (const [email, pw] of [['sofia@prueba.mx', 'otra-cosa-1'], ['nadie@prueba.mx', 'Reformer2026'], ['sincontra@prueba.mx', 'Reformer2026']]) {
      const res = await entrarCon(email, pw);
      expect(res.status, email).toBe(401);
      expect(await codigoDe(res), email).toBe('INVALID_EMAIL_OR_PASSWORD');
    }
  });

  it('cuenta en pausa: con la correcta dice pausa y no abre sesión; con la mala, «no coinciden»', async () => {
    const id = await conContrasena('pausa@prueba.mx', 'Reformer2026');
    await db.update(student).set({ active: false }).where(eq(student.id, id));
    const bien = await entrarCon('pausa@prueba.mx', 'Reformer2026');
    expect(bien.status).toBe(403);
    expect(await codigoDe(bien)).toBe(ALUMNA_AUTH_ERRORS.inactive);
    expect(bien.headers.get('set-cookie') ?? '').not.toContain('session_token=');
    expect(await codigoDe(await entrarCon('pausa@prueba.mx', 'otra-cosa-1'))).toBe('INVALID_EMAIL_OR_PASSWORD');
  });

  it('el sexto intento da DEMASIADOS_INTENTOS aunque sea la correcta; el código sigue sirviendo', async () => {
    await conContrasena('sofia@prueba.mx', 'Reformer2026');
    for (let i = 0; i < 5; i++) expect((await entrarCon('sofia@prueba.mx', `mala-${i}-xx`)).status).toBe(401);
    const sexto = await entrarCon('sofia@prueba.mx', 'Reformer2026');
    expect(sexto.status).toBe(429);
    expect(await codigoDe(sexto)).toBe(ALUMNA_AUTH_ERRORS.tooManyTries);
    expect((await post('/sign-in/email-otp', { email: 'sofia@prueba.mx', otp: await askCode('sofia@prueba.mx') })).status).toBe(200);
  });

  it('entrar bien borra los fallos de ese correo', async () => {
    await conContrasena('sofia@prueba.mx', 'Reformer2026');
    for (let i = 0; i < 4; i++) await entrarCon('sofia@prueba.mx', `mala-${i}-xx`);
    expect((await entrarCon('sofia@prueba.mx', 'Reformer2026')).status).toBe(200);
    for (let i = 0; i < 4; i++) await entrarCon('sofia@prueba.mx', `mala-${i}-yy`);
    expect((await entrarCon('sofia@prueba.mx', 'Reformer2026')).status).toBe(200);
  });

  it('veintiuna entradas buenas en un minuto desde la misma IP: la 21 la corta Better Auth (customRules), no los fallos', async () => {
    await conContrasena('sofia@prueba.mx', 'Reformer2026');
    const ip = '10.9.9.9';
    // Entrar bien no deja fallos: lo único que puede cortar la 21 es el tope por minuto de customRules.
    for (let i = 0; i < 20; i++) expect((await entrarCon('sofia@prueba.mx', 'Reformer2026', ip)).status).toBe(200);
    const res = await entrarCon('sofia@prueba.mx', 'Reformer2026', ip);
    expect(res.status).toBe(429);
    expect(await codigoDe(res)).not.toBe(ALUMNA_AUTH_ERRORS.tooManyTries);
  });

  it('intentos a la vez al mismo correo: solo cinco llegan a comprobar la contraseña, el resto DEMASIADOS_INTENTOS', async () => {
    await conContrasena('sofia@prueba.mx', 'Reformer2026');
    const res = await Promise.all(Array.from({ length: 30 }, (_, i) => entrarCon('sofia@prueba.mx', `mala-${i}-xx`, `10.7.0.${i + 1}`)));
    const estados = res.map((r) => r.status);
    expect(estados.filter((x) => x === 401)).toHaveLength(5);
    expect(estados.filter((x) => x === 429)).toHaveLength(25);
    for (const r of res.filter((x) => x.status === 429)) expect(await codigoDe(r)).toBe(ALUMNA_AUTH_ERRORS.tooManyTries);
    expect((await entrarCon('sofia@prueba.mx', 'Reformer2026')).status).toBe(429);
  });

  it('la cuenta en pausa con la contraseña correcta no cuenta como fallo', async () => {
    const id = await conContrasena('pausa@prueba.mx', 'Reformer2026');
    await db.update(student).set({ active: false }).where(eq(student.id, id));
    for (let i = 0; i < 6; i++) expect((await entrarCon('pausa@prueba.mx', 'Reformer2026')).status).toBe(403);
  });

  it('no se crea cuenta por /sign-up/email', async () => {
    expect((await post('/sign-up/email', { email: 'nueva@prueba.mx', password: 'Reformer2026', name: 'Ana' })).status).toBe(404);
    expect(await db.select().from(student)).toEqual([]);
  });
});

describe('el pase', () => {
  it('entrar con código deja un pase de 15 minutos atado a esa sesión', async () => {
    const res = await enter('sofia@prueba.mx');
    const s = await auth.api.getSession({ headers: new Headers({ cookie: cookieOf(res) }) });
    const [p] = await db.select().from(studentVerification).where(eq(studentVerification.identifier, paseId(s!.session.id)));
    expect(p.value).toBe(s!.user.id);
    const min = (p.expiresAt.getTime() - Date.now()) / 60_000;
    expect(min).toBeGreaterThan(14);
    expect(min).toBeLessThanOrEqual(15);
  });
});
