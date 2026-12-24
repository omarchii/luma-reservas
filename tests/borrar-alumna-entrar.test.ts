import { handleOAuthUserInfo } from 'better-auth/oauth2';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { student, studentAccount, studentHealth, studentSession } from '@/db/schema';
import { ALUMNA_AUTH_PATH, createAlumnaAuth, type AlumnaAuth } from '@/lib/alumna-auth';
import { borrarAlumna, loQueQuedo, planBorrarAlumna } from '@/lib/apertura/borrar-alumna';
import { makeStudio } from './helpers/booking';
import { AHORA, ELLA, escenaCompleta } from './helpers/borrar-alumna';
import { createTestDb } from './helpers/db';

/* Volver a entrar después de borrarse, con el mismo correo y por Better Auth de verdad: es una cuenta nueva y vacía. */

const BASE = 'http://reservas.localhost:3000';
const emailSpy = vi.hoisted(() => vi.fn(async (m: { to: string; text: string }) => void m));
vi.mock('@/lib/email', () => ({ sendEmail: emailSpy }));

let db: Db;
let auth: AlumnaAuth;
let vieja: string;
/** Qué respondió entrar con su contraseña antes de borrarse: 200, sí servía. */
let conSuContrasena: number;
const SU_CONTRASENA = 'Reformer2026';
beforeEach(async () => {
  vi.stubEnv('ALUMNA_HOST', 'reservas.localhost:3000');
  vi.stubEnv('GOOGLE_CLIENT_ID', 'id-de-prueba');
  vi.stubEnv('GOOGLE_CLIENT_SECRET', 'secreto-de-prueba');
  emailSpy.mockClear();
  db = await createTestDb();
  auth = createAlumnaAuth(db);
  vieja = (await escenaCompleta(db, await makeStudio(db))).id;
  await db.insert(studentAccount).values({ id: 'su-google', accountId: 'g-ella', providerId: 'google', userId: vieja });
  await db.update(studentAccount).set({ password: await (await auth.$context).password.hash(SU_CONTRASENA) }).where(eq(studentAccount.providerId, 'credential'));
  conSuContrasena = (await post('/sign-in/email', { email: ELLA.email, password: SU_CONTRASENA })).status;
  const p = await planBorrarAlumna(db, ELLA.email, AHORA, { renuncia: true });
  await borrarAlumna(db, { correo: ELLA.email, codigo: p!.codigo, renuncia: true }, AHORA);
});
afterEach(() => vi.unstubAllEnvs());

let n = 0;
const post = (path: string, body: unknown, cookie?: string) =>
  auth.handler(
    new Request(`${BASE}${ALUMNA_AUTH_PATH}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: BASE, 'x-real-ip': `10.9.0.${++n}`, ...(cookie ? { cookie } : {}) },
      body: JSON.stringify(body),
    }),
  );

/** La cuenta nueva: sola con ese correo, sin nada de la de antes, y la borrada sigue vacía. */
async function esOtraCuenta() {
  const suyas = await db.select().from(student).where(eq(student.email, ELLA.email));
  expect(suyas).toHaveLength(1);
  expect(suyas[0].id).not.toBe(vieja);
  expect(suyas[0]).toMatchObject({ active: true, phone: null, birthDate: null, emergencyName: '', termsAcceptedAt: null, healthAskedAt: null });
  expect(await db.select().from(studentHealth)).toEqual([]);
  expect((await db.select().from(studentSession)).map((s) => s.userId)).toEqual([suyas[0].id]);
  expect(await planBorrarAlumna(db, ELLA.email, AHORA)).toMatchObject({ studentId: suyas[0].id, seQueda: { ventas: 0, pagos: 0, asistencias: 0, paquetes: 0 }, reservas: [], sinUsar: [], porLeer: [] });
  expect(await loQueQuedo(db, vieja)).toEqual([]);
}

describe('volver a entrar después de borrarse', () => {
  it('con un código a su correo', async () => {
    expect((await post('/email-otp/send-verification-otp', { email: ELLA.email, type: 'sign-in' })).status).toBe(200);
    const otp = emailSpy.mock.calls.at(-1)![0].text.match(/\b\d{6}\b/)![0];
    expect((await post('/sign-in/email-otp', { email: ELLA.email, otp })).status).toBe(200);
    await esOtraCuenta();
  });

  it('con la misma cuenta de Google', async () => {
    type OAuthCtx = Parameters<typeof handleOAuthUserInfo>[0];
    const c = { context: await auth.$context, request: new Request(BASE), headers: new Headers() } as unknown as OAuthCtx;
    const r = await handleOAuthUserInfo(c, { userInfo: { id: 'g-ella', email: ELLA.email, emailVerified: true, name: 'Xiomara Zarzuela', image: null }, account: { providerId: 'google', accountId: 'g-ella' } });
    expect(r.error).toBeNull();
    await esOtraCuenta();
    expect(await db.select({ de: studentAccount.accountId }).from(studentAccount)).toEqual([{ de: 'g-ella' }]);
  });

  it('su contraseña de antes ya no entra', async () => {
    expect(conSuContrasena).toBe(200);
    expect((await post('/sign-in/email', { email: ELLA.email, password: SU_CONTRASENA })).status).toBe(401);
    expect(await db.select().from(studentSession)).toEqual([]);
  });
});
