import { inspect } from 'node:util';
import { eq } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { student, studentRateLimit, studentVerification } from '@/db/schema';
import { ALUMNA_AUTH_PATH, createAlumnaAuth, type AlumnaAuth } from '@/lib/alumna-auth';
import { authMessage } from '@/lib/alumna/auth-messages';
import { CODES_PER_EMAIL, CODES_PER_IP } from '@/lib/alumna/code-limit';
import { CODES_PER_STUDENT, EMAIL_TAKEN, SAME_EMAIL, confirmEmailChange, createEmailChangeLimiter, requestEmailChange } from '@/lib/alumna/email-change';
import { createTestDb } from './helpers/db';

const BASE = 'http://reservas.localhost:3000';
const VIEJO = 'sofia@prueba.mx';
const NUEVO = 'sofia.nueva@prueba.mx';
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
  emailSpy.mockReset();
  emailSpy.mockImplementation(async () => undefined);
});

/** Cada petición con su IP (el límite de Better Auth es por IP). */
function post(path: string, body: unknown) {
  n += 1;
  return auth.handler(
    new Request(`${BASE}${ALUMNA_AUTH_PATH}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: BASE, 'x-real-ip': `10.2.${Math.floor(n / 250)}.${(n % 250) + 1}` },
      body: JSON.stringify(body),
    }),
  );
}
const lastMail = () => emailSpy.mock.calls.at(-1)![0];
const lastCode = () => lastMail().text.match(/\b\d{6}\b/)![0];

/** Entra con código y devuelve los encabezados de su sesión, como los recibe una acción de servidor. */
async function enter(email: string): Promise<Headers> {
  expect((await post('/email-otp/send-verification-otp', { email, type: 'sign-in' })).status).toBe(200);
  const res = await post('/sign-in/email-otp', { email, otp: lastCode() });
  expect(res.status).toBe(200);
  return new Headers({ cookie: res.headers.get('set-cookie')!.split(';')[0], 'x-real-ip': '10.9.9.9' });
}

/** Sofía con su sesión: quién es (como `Alumna`) y sus encabezados. */
async function sofia() {
  const headers = await enter(VIEJO);
  const [row] = await db.select().from(student).where(eq(student.email, VIEJO));
  await db.update(student).set({ name: 'Sofía' }).where(eq(student.id, row.id));
  const sessionId = (await auth.api.getSession({ headers }))!.session.id;
  return { headers, sessionId, who: { id: row.id, email: VIEJO, name: 'Sofía' } };
}

const email = async () => (await db.select({ email: student.email }).from(student))[0].email;

describe('pedir el código', () => {
  it('lo manda al correo nuevo, limpio; hasta confirmarlo sigue el de antes', async () => {
    const { headers, who, sessionId } = await sofia();
    await requestEmailChange(auth, db, createEmailChangeLimiter(), { who, sessionId, raw: { newEmail: '  Sofia.Nueva@Prueba.MX ' }, headers });
    expect(lastMail().to).toBe(NUEVO);
    expect(await email()).toBe(VIEJO);
  });

  it('con su mismo correo, lo dice junto al campo y no manda nada', async () => {
    const { headers, who, sessionId } = await sofia();
    emailSpy.mockClear();
    await expect(requestEmailChange(auth, db, createEmailChangeLimiter(), { who, sessionId, raw: { newEmail: 'SOFIA@prueba.mx' }, headers })).rejects.toMatchObject({ message: SAME_EMAIL, field: 'newEmail' });
    expect(emailSpy).not.toHaveBeenCalled();
  });

  it('un correo mal escrito, junto al campo', async () => {
    const { headers, who, sessionId } = await sofia();
    await expect(requestEmailChange(auth, db, createEmailChangeLimiter(), { who, sessionId, raw: { newEmail: 'sofia@' }, headers })).rejects.toMatchObject({ message: 'Revisa el correo, parece que le falta algo.', field: 'newEmail' });
    await expect(requestEmailChange(auth, db, createEmailChangeLimiter(), { who, sessionId, raw: null, headers })).rejects.toMatchObject({ message: 'Revisa los datos.' });
  });

  it(`al código número ${CODES_PER_EMAIL + 1} para el mismo correo nuevo, pide esperar`, async () => {
    const { headers, who, sessionId } = await sofia();
    const limiter = createEmailChangeLimiter();
    for (let i = 0; i < CODES_PER_EMAIL; i++) await requestEmailChange(auth, db, limiter, { who, sessionId, raw: { newEmail: NUEVO }, headers });
    emailSpy.mockClear();
    await expect(requestEmailChange(auth, db, limiter, { who, sessionId, raw: { newEmail: NUEVO }, headers })).rejects.toMatchObject({
      message: 'Ya te mandamos varios códigos. Espera unos minutos y pide otro.',
      field: 'newEmail',
    });
    expect(emailSpy).not.toHaveBeenCalled();
  });

  it(`una alumna no puede pedir más de ${CODES_PER_STUDENT} códigos aunque cambie de correo nuevo`, async () => {
    const { headers, who, sessionId } = await sofia();
    const limiter = createEmailChangeLimiter();
    for (let i = 0; i < CODES_PER_STUDENT; i++) await requestEmailChange(auth, db, limiter, { who, sessionId, raw: { newEmail: `otro${i}@prueba.mx` }, headers });
    emailSpy.mockClear();
    await expect(requestEmailChange(auth, db, limiter, { who, sessionId, raw: { newEmail: 'otro-mas@prueba.mx' }, headers })).rejects.toMatchObject({
      message: 'Ya te mandamos varios códigos. Espera unos minutos y pide otro.',
      field: 'newEmail',
    });
    expect(emailSpy).not.toHaveBeenCalled();
  });

  it('10 al día por alumna, aunque pasen los 15 minutos; dice desde cuándo puede pedir otro y las demás siguen', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      const inicio = new Date('2027-01-08T14:00:00Z'); // 9 AM de Cancún
      vi.setSystemTime(inicio);
      const { headers, who, sessionId } = await sofia();
      emailSpy.mockClear();
      const limiter = createEmailChangeLimiter();
      const pedir = (i: number) => requestEmailChange(auth, db, limiter, { who, sessionId, raw: { newEmail: `otro${i}@prueba.mx` }, headers });
      for (let i = 0; i < 10; i++) {
        vi.setSystemTime(new Date(inicio.getTime() + i * 16 * 60_000));
        await pedir(i);
      }
      vi.setSystemTime(new Date(inicio.getTime() + 11 * 16 * 60_000));
      await expect(pedir(11)).rejects.toMatchObject({ message: 'Ya te mandamos varios códigos hoy. Pide otro después de las 7:00 PM.', field: 'newEmail' });
      expect(emailSpy).toHaveBeenCalledTimes(10);
      // A otra persona le sigue llegando el suyo.
      await enter('ana@prueba.mx');
      expect(emailSpy).toHaveBeenCalledTimes(11);
    } finally {
      vi.useRealTimers();
    }
  });

  it('a un correo que ya tiene cuenta: responde igual, no manda nada y cuenta en el límite', async () => {
    await enter(NUEVO); // otra alumna ya entra con ese correo
    const { headers, who, sessionId } = await sofia();
    await db.delete(studentRateLimit); // sin contar el código con el que ella entró
    const limiter = createEmailChangeLimiter();
    emailSpy.mockClear();
    await expect(requestEmailChange(auth, db, limiter, { who, sessionId, raw: { newEmail: NUEVO }, headers })).resolves.toBeUndefined();
    expect(emailSpy).not.toHaveBeenCalled();
    // Confirmar con cualquier código dice lo mismo que un código equivocado: nada revela que ese correo existe.
    await expect(confirmEmailChange(auth, db, { who, sessionId, raw: { newEmail: NUEVO, otp: '123456' }, headers })).rejects.toMatchObject({
      message: 'Mmm, ese código no coincide. ¿Puedes revisarlo de nuevo?',
      field: 'otp',
    });
    for (let i = 1; i < CODES_PER_EMAIL; i++) await requestEmailChange(auth, db, limiter, { who, sessionId, raw: { newEmail: NUEVO }, headers });
    await expect(requestEmailChange(auth, db, limiter, { who, sessionId, raw: { newEmail: NUEVO }, headers })).rejects.toMatchObject({ field: 'newEmail' });
  });
});

describe('confirmar con el código', () => {
  it('cambia el correo y le avisa al de antes', async () => {
    const { headers, who, sessionId } = await sofia();
    await requestEmailChange(auth, db, createEmailChangeLimiter(), { who, sessionId, raw: { newEmail: NUEVO }, headers });
    expect(await confirmEmailChange(auth, db, { who, sessionId, raw: { newEmail: NUEVO, otp: lastCode() }, headers })).toEqual({ email: NUEVO });
    expect(await email()).toBe(NUEVO);
    expect(lastMail()).toMatchObject({ to: VIEJO, subject: 'Cambió el correo de tu cuenta' });
  });

  it('un código equivocado lo dice junto al código, como al entrar', async () => {
    const { headers, who, sessionId } = await sofia();
    await requestEmailChange(auth, db, createEmailChangeLimiter(), { who, sessionId, raw: { newEmail: NUEVO }, headers });
    const wrong = lastCode() === '111111' ? '222222' : '111111';
    await expect(confirmEmailChange(auth, db, { who, sessionId, raw: { newEmail: NUEVO, otp: wrong }, headers })).rejects.toMatchObject({
      message: 'Mmm, ese código no coincide. ¿Puedes revisarlo de nuevo?',
      field: 'otp',
    });
    await expect(confirmEmailChange(auth, db, { who, sessionId, raw: { newEmail: NUEVO, otp: '12a' }, headers })).rejects.toMatchObject({ message: 'Escribe los 6 números del código.', field: 'otp' });
    expect(await email()).toBe(VIEJO);
  });

  it('un código vencido lo dice junto al código', async () => {
    const { headers, who, sessionId } = await sofia();
    await requestEmailChange(auth, db, createEmailChangeLimiter(), { who, sessionId, raw: { newEmail: NUEVO }, headers });
    const code = lastCode();
    await db.update(studentVerification).set({ expiresAt: new Date(Date.now() - 1000) });
    await expect(confirmEmailChange(auth, db, { who, sessionId, raw: { newEmail: NUEVO, otp: code }, headers })).rejects.toMatchObject({
      message: authMessage({ code: 'OTP_EXPIRED' }),
      field: 'otp',
    });
    expect(await email()).toBe(VIEJO);
  });

  it('después de tres intentos equivocados el código ya no sirve, y lo dice junto al código', async () => {
    const { headers, who, sessionId } = await sofia();
    await requestEmailChange(auth, db, createEmailChangeLimiter(), { who, sessionId, raw: { newEmail: NUEVO }, headers });
    const code = lastCode();
    const wrong = code === '111111' ? '222222' : '111111';
    for (let i = 0; i < 3; i++) await expect(confirmEmailChange(auth, db, { who, sessionId, raw: { newEmail: NUEVO, otp: wrong }, headers })).rejects.toMatchObject({ field: 'otp' });
    await expect(confirmEmailChange(auth, db, { who, sessionId, raw: { newEmail: NUEVO, otp: code }, headers })).rejects.toMatchObject({
      message: authMessage({ code: 'TOO_MANY_ATTEMPTS' }),
      field: 'otp',
    });
    expect(await email()).toBe(VIEJO);
  });

  it('si mientras tanto alguien se quedó con ese correo, lo dice', async () => {
    const { headers, who, sessionId } = await sofia();
    await requestEmailChange(auth, db, createEmailChangeLimiter(), { who, sessionId, raw: { newEmail: NUEVO }, headers });
    const code = lastCode();
    await enter(NUEVO);
    await expect(confirmEmailChange(auth, db, { who, sessionId, raw: { newEmail: NUEVO, otp: code }, headers })).rejects.toMatchObject({ message: EMAIL_TAKEN, field: 'newEmail' });
    expect(await db.select().from(student).where(eq(student.id, who.id))).toMatchObject([{ email: VIEJO }]);
  });

  it('si dos confirman el mismo correo a la vez, a la segunda le dice que ya tiene cuenta (sin anotar el correo)', async () => {
    const { headers, who, sessionId } = await sofia();
    await requestEmailChange(auth, db, createEmailChangeLimiter(), { who, sessionId, raw: { newEmail: NUEVO }, headers });
    const code = lastCode();
    await enter(NUEVO); // la otra ya se quedó con el correo...
    // ...pero Better Auth la buscó antes de que llegara: pasa su revisión y choca con el unique de student.email (23505).
    const { internalAdapter } = await auth.$context;
    const find = internalAdapter.findUserByEmail.bind(internalAdapter);
    const spyFind = vi.spyOn(internalAdapter, 'findUserByEmail').mockImplementation(async (e, opts) => (e === NUEVO ? null : find(e, opts)));
    const spyLog = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      await expect(confirmEmailChange(auth, db, { who, sessionId, raw: { newEmail: NUEVO, otp: code }, headers })).rejects.toMatchObject({ message: EMAIL_TAKEN, field: 'newEmail' });
      expect(spyFind.mock.calls.map((c) => c[0])).toContain(NUEVO);
      const logged = spyLog.mock.calls.flat().map((a) => inspect(a, { depth: 5 })).join('\n');
      expect(logged).not.toContain('sofia');
    } finally {
      spyFind.mockRestore();
      spyLog.mockRestore();
    }
    expect(await db.select().from(student).where(eq(student.id, who.id))).toMatchObject([{ email: VIEJO }]);
  });

  it('si el aviso al de antes no sale, el cambio queda y el registro no trae ningún correo', async () => {
    const { headers, who, sessionId } = await sofia();
    await requestEmailChange(auth, db, createEmailChangeLimiter(), { who, sessionId, raw: { newEmail: NUEVO }, headers });
    const code = lastCode();
    emailSpy.mockRejectedValueOnce(new Error(`Resend rechazó ${VIEJO}`));
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      await confirmEmailChange(auth, db, { who, sessionId, raw: { newEmail: NUEVO, otp: code }, headers });
      expect(await email()).toBe(NUEVO);
      const logged = spy.mock.calls.flat().map((a) => inspect(a, { depth: 5 })).join('\n');
      expect(logged).toContain('aviso de correo cambiado');
      expect(logged).not.toContain('sofia');
    } finally {
      spy.mockRestore();
    }
  });
});

describe('createEmailChangeLimiter: el tope por IP', () => {
  // Muchas alumnas, cada una a su correo, desde la misma IP: solo cuenta el de la IP.
  const pedirDesde = (limiter: ReturnType<typeof createEmailChangeLimiter>, i: number) => limiter.allow(`alumna-${i}`, `nuevo-${i}@prueba.mx`, '10.0.0.1', 1_000);

  it(`sin decir nada, ${CODES_PER_IP} por IP, como entrar`, () => {
    const limiter = createEmailChangeLimiter();
    for (let i = 0; i < CODES_PER_IP; i++) expect(pedirDesde(limiter, i)).toBe(true);
    expect(pedirDesde(limiter, CODES_PER_IP)).toBe(false);
  });

  // El de la app lo recibe de codesPerIp() (src/lib/alumna-auth.ts): 200 solo con el código fijo de las pruebas.
  it('toma el tope por IP que se le da', () => {
    const limiter = createEmailChangeLimiter({ perIp: CODES_PER_IP + 5 });
    for (let i = 0; i < CODES_PER_IP + 5; i++) expect(pedirDesde(limiter, i)).toBe(true);
    expect(pedirDesde(limiter, CODES_PER_IP + 5)).toBe(false);
  });
});
