import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { studentAccount, studentSession } from '@/db/schema';
import { ALUMNA_AUTH_PATH, createAlumnaAuth, type AlumnaAuth } from '@/lib/alumna-auth';
import { FALLOS_POR_CORREO, createFailLimiter } from '@/lib/alumna/contrasena-limites';
import { createTestDb } from './helpers/db';

/*
 * Caso 15, revisión de d76955e5: si al entrar con contraseña no se puede escribir la marca «sin código» (contrasena-base.ts),
 * la sesión no nace: 500, sin cookie, sin la fila de la sesión y sin contar como «no coinciden». Nunca una sesión de
 * contraseña sin marca (cambiaría el correo sin el código de hoy).
 */

const marca = vi.hoisted(() => ({ falla: false }));
vi.mock('@/lib/alumna/contrasena-base', async (original) => {
  const real = await original<typeof import('@/lib/alumna/contrasena-base')>();
  return {
    ...real,
    marcarSinCodigo: async (...args: Parameters<typeof real.marcarSinCodigo>) => {
      if (marca.falla) throw new Error('la base no respondió');
      return real.marcarSinCodigo(...args);
    },
  };
});
const emailSpy = vi.hoisted(() => vi.fn(async (msg: { to: string; subject: string; text: string }) => { void msg; }));
vi.mock('@/lib/email', () => ({ sendEmail: emailSpy }));

const BASE = 'http://reservas.localhost:3000';
const CORREO = 'sofia@prueba.mx';
const CLAVE = 'Reformer2026';

let db: Db;
let auth: AlumnaAuth;
let fallos: ReturnType<typeof createFailLimiter>;

beforeAll(() => {
  process.env.ALUMNA_HOST = 'reservas.localhost:3000';
});

beforeEach(async () => {
  db = await createTestDb();
  fallos = createFailLimiter();
  auth = createAlumnaAuth(db, { fallos });
  marca.falla = false;
  emailSpy.mockReset();
  emailSpy.mockImplementation(async () => undefined);
});

const post = (path: string, body: unknown) =>
  auth.handler(
    new Request(`${BASE}${ALUMNA_AUTH_PATH}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: BASE, 'x-real-ip': '10.4.4.4' },
      body: JSON.stringify(body),
    }),
  );

/** La cuenta nace por código y se le pone contraseña (con el hasheador de Better Auth). */
async function conContrasena() {
  expect((await post('/email-otp/send-verification-otp', { email: CORREO, type: 'sign-in' })).status).toBe(200);
  const code = emailSpy.mock.calls.at(-1)![0].text.match(/\b\d{6}\b/)![0];
  expect((await post('/sign-in/email-otp', { email: CORREO, otp: code })).status).toBe(200);
  const [s] = await db.select({ userId: studentSession.userId }).from(studentSession);
  const hash = await (await auth.$context).password.hash(CLAVE);
  await db.insert(studentAccount).values({ id: `cred-${s.userId}`, accountId: s.userId, providerId: 'credential', userId: s.userId, password: hash });
  await db.delete(studentSession);
}

describe('entrar con contraseña cuando la marca no se escribe', () => {
  it('500, sin cookie y sin la fila de la sesión', async () => {
    await conContrasena();
    marca.falla = true;
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const res = await post('/sign-in/email', { email: CORREO, password: CLAVE });
    error.mockRestore();
    expect(res.status).toBe(500);
    expect(res.headers.get('set-cookie')).toBeNull();
    expect(await db.select().from(studentSession)).toEqual([]);
  });

  it('no cuenta como «no coinciden»: tras más fallos de la marca que el tope, la contraseña correcta entra', async () => {
    await conContrasena();
    marca.falla = true;
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    for (let i = 0; i <= FALLOS_POR_CORREO; i++) expect((await post('/sign-in/email', { email: CORREO, password: CLAVE })).status).toBe(500);
    error.mockRestore();
    expect(fallos.blocked(CORREO, '10.4.4.4')).toBe(false);
    marca.falla = false;
    const res = await post('/sign-in/email', { email: CORREO, password: CLAVE });
    expect(res.status).toBe(200);
    expect(res.headers.get('set-cookie')).toContain('session_token');
    expect(await db.select().from(studentSession)).toHaveLength(1);
  });
});
