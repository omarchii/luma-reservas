import { eq } from 'drizzle-orm';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { student, studentAccount, studentSession, studentVerification } from '@/db/schema';
import { ALUMNA_AUTH_PATH, createAlumnaAuth, type AlumnaAuth } from '@/lib/alumna-auth';
import { createCodeLimiter } from '@/lib/alumna/code-limit';
import { confirmarCodigoContrasena, cuandoDeAhora, guardarContrasena, pedirCodigoContrasena, revisarCorreoNuevo, type ContrasenaDeps } from '@/lib/alumna/contrasena';
import { contrasenaQueSigue, paseId } from '@/lib/alumna/contrasena-base';
import { revisarDePrueba } from '@/lib/alumna/contrasena-filtrada';
import { createContrasenaLimites } from '@/lib/alumna/contrasena-limites';
import { FILTRADA, MUY_CORTA, NO_SE_GUARDO, PASE } from '@/lib/alumna/contrasena-textos';
import { createTestDb } from './helpers/db';

// El arranque es el de tests/alumna-contrasena-auth.test.ts (la copia de alumna-auth.test.ts, con la IP en cada petición).
const BASE = 'http://reservas.localhost:3000';
const emailSpy = vi.hoisted(() => vi.fn(async (msg: { to: string; subject: string; text: string }) => { void msg; }));
vi.mock('@/lib/email', () => ({ sendEmail: emailSpy }));

let db: Db;
let auth: AlumnaAuth;
let limites: ReturnType<typeof createContrasenaLimites>;
let n = 0;

beforeAll(() => {
  process.env.ALUMNA_HOST = 'reservas.localhost:3000';
});

beforeEach(async () => {
  db = await createTestDb();
  auth = createAlumnaAuth(db);
  limites = createContrasenaLimites();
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

const deps = (over: Partial<ContrasenaDeps> = {}): ContrasenaDeps => ({ auth, db, limites, codigos: createCodeLimiter(), revisar: revisarDePrueba(), ...over });

/** Entra con código: la cookie, la sesión y la alumna (con el pase que deja el código). */
async function sesionPorCodigo(email: string) {
  const res = await enter(email);
  const cookie = cookieOf(res);
  const s = (await auth.api.getSession({ headers: new Headers({ cookie }) }))!;
  return { cookie, sessionId: s.session.id, alumnaId: s.user.id };
}
const sesiones = (id: string) => db.select().from(studentSession).where(eq(studentSession.userId, id));
const guardar = (q: { alumnaId: string; sessionId: string }, password: string, enAlta = false, d = deps()) =>
  guardarContrasena(d, { alumnaId: q.alumnaId, sessionId: q.sessionId, enAlta, raw: { password } });
describe('guardarContrasena', () => {
  it('crear: escribe la fila credential, no cierra sesiones, gasta el pase y entra con ella', async () => {
    await sesionPorCodigo('sofia@prueba.mx');
    const hoy = await sesionPorCodigo('sofia@prueba.mx');
    expect(await guardar(hoy, 'Reformer2026')).toEqual({ creada: true });
    expect(await sesiones(hoy.alumnaId)).toHaveLength(2);
    expect((await post('/sign-in/email', { email: 'sofia@prueba.mx', password: 'Reformer2026' })).status).toBe(200);
    await expect(guardar(hoy, 'Reformer2027')).rejects.toMatchObject({ message: NO_SE_GUARDO, field: PASE });
  });

  it('cambiar: cierra las otras sesiones y deja la de hoy; la vieja ya no entra', async () => {
    await conContrasena('sofia@prueba.mx', 'Reformer2026');
    const otra = await sesionPorCodigo('sofia@prueba.mx');
    const hoy = await sesionPorCodigo('sofia@prueba.mx');
    expect(await guardar(hoy, 'Pilates2027')).toEqual({ creada: false });
    expect((await sesiones(hoy.alumnaId)).map((s) => s.id)).toEqual([hoy.sessionId]);
    expect(await auth.api.getSession({ headers: new Headers({ cookie: otra.cookie }) })).toBeNull();
    expect((await post('/sign-in/email', { email: 'sofia@prueba.mx', password: 'Reformer2026' })).status).toBe(401);
    expect((await post('/sign-in/email', { email: 'sofia@prueba.mx', password: 'Pilates2027' })).status).toBe(200);
  });

  it('rechaza corta, más de 128 y muy conocida, sin gastar el pase', async () => {
    const hoy = await sesionPorCodigo('sofia@prueba.mx');
    await expect(guardar(hoy, 'luma1')).rejects.toMatchObject({ message: MUY_CORTA, field: 'password' });
    await expect(guardar(hoy, 'a'.repeat(129))).rejects.toMatchObject({ message: NO_SE_GUARDO });
    await expect(guardar(hoy, 'pilates123')).rejects.toMatchObject({ message: FILTRADA, field: 'password' });
    expect(await guardar(hoy, 'Reformer2026')).toEqual({ creada: true });
  });

  it('si el servicio de filtradas no responde, guarda y lo anota sin la contraseña (Decidido 2)', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const hoy = await sesionPorCodigo('sofia@prueba.mx');
    expect(await guardar(hoy, 'Reformer2026', false, deps({ revisar: async () => 'sin-respuesta' }))).toEqual({ creada: true });
    const anotado = warn.mock.calls.flat().join(' ');
    expect(anotado).toContain('[contraseña] no se pudo revisar si es conocida');
    expect(anotado).not.toContain('Reformer2026');
    warn.mockRestore();
  });

  it('en el alta no manda «Creaste…»; después sí (Decidido 9)', async () => {
    const a = await sesionPorCodigo('nueva@prueba.mx');
    emailSpy.mockClear();
    await guardar(a, 'Reformer2026', true);
    expect(emailSpy).not.toHaveBeenCalled();
    const b = await sesionPorCodigo('otra@prueba.mx');
    emailSpy.mockClear();
    await guardar(b, 'Reformer2026');
    expect(emailSpy.mock.calls.at(-1)![0].subject).toBe('Creaste tu contraseña de LÜMA');
  });
});

describe('la hoja que sigue tras entrar (contrasenaQueSigue)', () => {
  it('sin contraseña: «crear» una sola vez; con contraseña: «cambiar» cada vez; con alta pendiente: nada y descarta el pase', async () => {
    const a = await sesionPorCodigo('sofia@prueba.mx');
    expect(await contrasenaQueSigue(db, { ...a, enAlta: false })).toBe('crear');
    const b = await sesionPorCodigo('sofia@prueba.mx');
    expect(await contrasenaQueSigue(db, { ...b, enAlta: false })).toBeNull();
    await conContrasena('ana@prueba.mx', 'Reformer2026');
    const c = await sesionPorCodigo('ana@prueba.mx');
    expect(await contrasenaQueSigue(db, { ...c, enAlta: false })).toBe('cambiar');
    const c2 = await sesionPorCodigo('ana@prueba.mx');
    expect(await contrasenaQueSigue(db, { ...c2, enAlta: false })).toBe('cambiar');
    const d = await sesionPorCodigo('eva@prueba.mx');
    expect(await contrasenaQueSigue(db, { ...d, enAlta: true })).toBeNull();
    await expect(guardar(d, 'Reformer2026', true)).rejects.toMatchObject({ field: PASE });
  });

  it('entrar con contraseña no da pase: no sale ninguna hoja', async () => {
    await conContrasena('ana@prueba.mx', 'Reformer2026');
    const res = await post('/sign-in/email', { email: 'ana@prueba.mx', password: 'Reformer2026' });
    const s = (await auth.api.getSession({ headers: new Headers({ cookie: cookieOf(res) }) }))!;
    expect(await contrasenaQueSigue(db, { alumnaId: s.user.id, sessionId: s.session.id, enAlta: false })).toBeNull();
  });
});

describe('Tu cuenta: el código de la contraseña', () => {
  it('pide el código forget-password, lo confirma (y lo borra), deja el pase y guarda', async () => {
    const hoy = await sesionPorCodigo('sofia@prueba.mx');
    await db.delete(studentVerification).where(eq(studentVerification.identifier, paseId(hoy.sessionId))); // sin el pase del código de entrar
    const alumna = { id: hoy.alumnaId, email: 'sofia@prueba.mx' };
    emailSpy.mockClear();
    await pedirCodigoContrasena(deps(), { alumna, headers: new Headers({ 'x-real-ip': '10.3.3.3' }) });
    const msg = emailSpy.mock.calls.at(-1)![0];
    expect(msg.subject).toMatch(/^\d{6} es tu código para tu contraseña de LÜMA$/);
    const otp = msg.text.match(/\b\d{6}\b/)![0];
    await confirmarCodigoContrasena(deps(), { alumna, sessionId: hoy.sessionId, raw: { otp } });
    expect(await db.select().from(studentVerification).where(eq(studentVerification.identifier, 'forget-password-otp-sofia@prueba.mx'))).toEqual([]);
    expect(await guardar(hoy, 'Reformer2026')).toEqual({ creada: true });
  });
});

describe('paso 1: revisarCorreoNuevo', () => {
  it('libre, tiene cuenta, en pausa y correo incompleto', async () => {
    const h = new Headers({ 'x-real-ip': '10.4.4.4' });
    expect(await revisarCorreoNuevo(deps(), { raw: { email: 'nueva@prueba.mx' }, headers: h })).toBe('libre');
    const { alumnaId } = await sesionPorCodigo('sofia@prueba.mx');
    expect(await revisarCorreoNuevo(deps(), { raw: { email: ' Sofia@Prueba.mx ' }, headers: h })).toBe('tiene-cuenta');
    await db.update(student).set({ active: false }).where(eq(student.id, alumnaId));
    expect(await revisarCorreoNuevo(deps(), { raw: { email: 'sofia@prueba.mx' }, headers: h })).toBe('en-pausa');
    await expect(revisarCorreoNuevo(deps(), { raw: { email: 'sofia@prueba' }, headers: h })).rejects.toMatchObject({ field: 'email' });
  });
});

it('«Cuándo» con la hora de Cancún', () => {
  expect(cuandoDeAhora(new Date('2026-12-16T01:12:00Z'))).toBe('Martes 15 de diciembre, 8:12 PM');
});
