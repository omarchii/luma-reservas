import { eq } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { student, studentAccount, studentRateLimit, studentSession, studentVerification } from '@/db/schema';
import { ALUMNA_AUTH_PATH, createAlumnaAuth, type AlumnaAuth } from '@/lib/alumna-auth';
import { authMessage } from '@/lib/alumna/auth-messages';
import { CODES_PER_EMAIL, CODES_PER_IP, createCodeLimiter } from '@/lib/alumna/code-limit';
import { confirmarCodigoContrasena, pedirCodigoContrasena, type ContrasenaDeps } from '@/lib/alumna/contrasena';
import { faltaCodigo, sinCodigoId } from '@/lib/alumna/contrasena-base';
import { revisarDePrueba } from '@/lib/alumna/contrasena-filtrada';
import { createContrasenaLimites } from '@/lib/alumna/contrasena-limites';
import { FALTA_CODIGO, confirmEmailChange, confirmarCodigoDeHoy, createEmailChangeLimiter, pedirCodigoDeHoy, requestEmailChange } from '@/lib/alumna/email-change';
import { GENERIC_ERROR } from '@/lib/messages';
import { createTestDb } from './helpers/db';

/*
 * Caso 15 (ELECCIONES-ACCESO, «Caso 15 · código al correo de hoy», 2026-12-16): si la sesión entró con contraseña, cambiar
 * el correo pide antes un código al correo de hoy. Con un código ya probado en esa sesión (al entrar o en Tu cuenta) o
 * entrando con Google, como hoy. El servidor lo exige: no basta con esconder el paso en la pantalla.
 */

const BASE = 'http://reservas.localhost:3000';
const VIEJO = 'sofia@prueba.mx';
const NUEVO = 'sofia.nueva@prueba.mx';
const CLAVE = 'Reformer2026';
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

function post(path: string, body: unknown) {
  n += 1;
  return auth.handler(
    new Request(`${BASE}${ALUMNA_AUTH_PATH}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: BASE, 'x-real-ip': `10.3.${Math.floor(n / 250)}.${(n % 250) + 1}` },
      body: JSON.stringify(body),
    }),
  );
}
const lastMail = () => emailSpy.mock.calls.at(-1)![0];
const lastCode = () => lastMail().text.match(/\b\d{6}\b/)![0];
const otroQue = (c: string) => (c === '111111' ? '222222' : '111111');

type Quien = { headers: Headers; sessionId: string; who: { id: string; email: string; name: string } };

async function sesionDe(res: Response): Promise<Quien> {
  expect(res.status).toBe(200);
  const headers = new Headers({ cookie: res.headers.get('set-cookie')!.split(';')[0], 'x-real-ip': '10.9.9.9' });
  const s = (await auth.api.getSession({ headers }))!;
  return { headers, sessionId: s.session.id, who: { id: s.user.id, email: s.user.email, name: 'Sofía' } };
}
async function porCodigo(email = VIEJO): Promise<Quien> {
  expect((await post('/email-otp/send-verification-otp', { email, type: 'sign-in' })).status).toBe(200);
  return sesionDe(await post('/sign-in/email-otp', { email, otp: lastCode() }));
}
/** La cuenta nace por código y se le pone contraseña (con el hasheador de Better Auth). */
async function conContrasena(email = VIEJO) {
  const q = await porCodigo(email);
  const hash = await (await auth.$context).password.hash(CLAVE);
  await db.insert(studentAccount).values({ id: `cred-${q.who.id}`, accountId: q.who.id, providerId: 'credential', userId: q.who.id, password: hash });
  return q;
}
const porContrasena = async (email = VIEJO) => sesionDe(await post('/sign-in/email', { email, password: CLAVE }));

const deps = (over: Partial<ContrasenaDeps> = {}): ContrasenaDeps => ({ auth, db, limites: createContrasenaLimites(), codigos: createCodeLimiter(), revisar: revisarDePrueba(), ...over });
const pedirCambio = (q: Quien, newEmail = NUEVO, limiter = createEmailChangeLimiter()) => requestEmailChange(auth, db, limiter, { who: q.who, sessionId: q.sessionId, raw: { newEmail }, headers: q.headers });
const correoDeLaCuenta = async () => (await db.select({ email: student.email }).from(student))[0].email;

describe('la marca de la sesión que entró con contraseña', () => {
  it('entrar con contraseña la pone, atada a esa sesión; entrar con código no', async () => {
    const codigo = await conContrasena();
    const clave = await porContrasena();
    expect(await faltaCodigo(db, clave.sessionId, clave.who.id)).toBe(true);
    expect(await faltaCodigo(db, codigo.sessionId, codigo.who.id)).toBe(false);
    // De otra alumna no cuenta.
    expect(await faltaCodigo(db, clave.sessionId, 'otra')).toBe(false);
  });

  it('dura lo que la sesión: Better Auth borra lo vencido de student_verification y la marca no vence', async () => {
    await conContrasena();
    const clave = await porContrasena();
    const [fila] = await db.select().from(studentVerification).where(eq(studentVerification.identifier, sinCodigoId(clave.sessionId)));
    expect(fila.value).toBe(clave.who.id);
    expect(fila.expiresAt.getTime()).toBeGreaterThan(Date.now() + 10 * 365 * 24 * 3600_000);
  });

  it('al entrar otra vez con contraseña se van las marcas de las sesiones que ya no existen', async () => {
    await conContrasena();
    const vieja = await porContrasena();
    await db.delete(studentSession).where(eq(studentSession.id, vieja.sessionId));
    await porContrasena();
    expect(await db.select().from(studentVerification).where(eq(studentVerification.identifier, sinCodigoId(vieja.sessionId)))).toEqual([]);
  });

  it('una contraseña equivocada no deja marca ni sesión', async () => {
    await conContrasena();
    const antes = await db.select().from(studentVerification);
    expect((await post('/sign-in/email', { email: VIEJO, password: 'Otra2026xx' })).status).toBe(401);
    expect(await db.select().from(studentVerification)).toEqual(antes);
  });
});

describe('cambiar el correo con la sesión que entró con contraseña', () => {
  it('sin el código del correo de hoy, el servidor no manda el código al correo nuevo ni cambia nada', async () => {
    await conContrasena();
    const clave = await porContrasena();
    emailSpy.mockClear();
    // Con su código propio (`falta_codigo`), para que la pestaña que abrió antes vaya a «Primero, tu código.»; el texto, el
    // genérico de siempre.
    await expect(pedirCambio(clave)).rejects.toMatchObject({ message: GENERIC_ERROR, field: 'newEmail', code: FALTA_CODIGO });
    expect(emailSpy).not.toHaveBeenCalled();
    await expect(confirmEmailChange(auth, db, { who: clave.who, sessionId: clave.sessionId, raw: { newEmail: NUEVO, otp: '123456' }, headers: clave.headers })).rejects.toMatchObject({
      message: GENERIC_ERROR,
      field: 'otp',
    });
    expect(await correoDeLaCuenta()).toBe(VIEJO);
  });

  it('el código va al correo de hoy con su correo; con él bien, se quita la marca y el cambio sigue como hoy', async () => {
    await conContrasena();
    const clave = await porContrasena();
    emailSpy.mockClear();
    await pedirCodigoDeHoy(deps(), { alumna: clave.who, sessionId: clave.sessionId, headers: clave.headers });
    expect(emailSpy).toHaveBeenCalledTimes(1);
    expect(lastMail().to).toBe(VIEJO);
    expect(lastMail().subject).toBe(`${lastCode()} es tu código para confirmar que eres tú`);
    await confirmarCodigoDeHoy(deps(), { alumna: clave.who, sessionId: clave.sessionId, raw: { otp: lastCode() } });
    expect(await faltaCodigo(db, clave.sessionId, clave.who.id)).toBe(false);
    // Ya usado, el mismo código no sirve otra vez.
    const usado = lastCode();
    await pedirCambio(clave);
    expect(lastMail().to).toBe(NUEVO);
    expect(await confirmEmailChange(auth, db, { who: clave.who, sessionId: clave.sessionId, raw: { newEmail: NUEVO, otp: lastCode() }, headers: clave.headers })).toEqual({ email: NUEVO });
    expect(await correoDeLaCuenta()).toBe(NUEVO);
    await expect(confirmarCodigoDeHoy(deps(), { alumna: clave.who, sessionId: clave.sessionId, raw: { otp: usado } })).rejects.toMatchObject({ field: 'otp' });
  });

  it('el código probado vale toda la sesión, pero solo esa: otra sesión con contraseña lo pide aparte', async () => {
    await conContrasena();
    const una = await porContrasena();
    const otra = await porContrasena();
    await pedirCodigoDeHoy(deps(), { alumna: una.who, sessionId: una.sessionId, headers: una.headers });
    await confirmarCodigoDeHoy(deps(), { alumna: una.who, sessionId: una.sessionId, raw: { otp: lastCode() } });
    await expect(pedirCambio(otra)).rejects.toMatchObject({ message: GENERIC_ERROR });
    await expect(pedirCambio(una)).resolves.toBeUndefined();
  });

  it('entrar con contraseña en A y luego en B: A sigue sin poder cambiar el correo (la marca de A no se va)', async () => {
    await conContrasena();
    const a = await porContrasena();
    const b = await porContrasena();
    await expect(pedirCambio(a)).rejects.toMatchObject({ message: GENERIC_ERROR, code: FALTA_CODIGO });
    expect(await faltaCodigo(db, a.sessionId, a.who.id)).toBe(true);
    expect(await faltaCodigo(db, b.sessionId, b.who.id)).toBe(true);
  });

  it('si a la sesión ya no le falta el código, pedirlo no manda nada ni gasta los topes', async () => {
    await conContrasena();
    const codigo = await porCodigo();
    const limites = createContrasenaLimites();
    const pedirCodigo = vi.spyOn(limites, 'pedirCodigo');
    const codigos = createCodeLimiter();
    const allow = vi.spyOn(codigos, 'allow');
    emailSpy.mockClear();
    await expect(pedirCodigoDeHoy(deps({ limites, codigos }), { alumna: codigo.who, sessionId: codigo.sessionId, headers: codigo.headers })).resolves.toBe(false);
    expect(emailSpy).not.toHaveBeenCalled();
    expect(pedirCodigo).not.toHaveBeenCalled();
    expect(allow).not.toHaveBeenCalled();
    // Con la marca, sí: lo manda y dice que lo mandó.
    const clave = await porContrasena();
    await expect(pedirCodigoDeHoy(deps({ limites, codigos }), { alumna: clave.who, sessionId: clave.sessionId, headers: clave.headers })).resolves.toBe(true);
    expect(emailSpy).toHaveBeenCalledTimes(1);
  });

  it('un código equivocado lo dice junto al código, como los demás, y la marca sigue', async () => {
    await conContrasena();
    const clave = await porContrasena();
    await pedirCodigoDeHoy(deps(), { alumna: clave.who, sessionId: clave.sessionId, headers: clave.headers });
    await expect(confirmarCodigoDeHoy(deps(), { alumna: clave.who, sessionId: clave.sessionId, raw: { otp: otroQue(lastCode()) } })).rejects.toMatchObject({
      message: authMessage({ code: 'INVALID_OTP' }),
      field: 'otp',
    });
    await expect(confirmarCodigoDeHoy(deps(), { alumna: clave.who, sessionId: clave.sessionId, raw: { otp: 'abc' } })).rejects.toMatchObject({ field: 'otp' });
    expect(await faltaCodigo(db, clave.sessionId, clave.who.id)).toBe(true);
  });

  it('el código de entrar o el de la contraseña no sirven aquí: solo el de este paso', async () => {
    await conContrasena();
    const clave = await porContrasena();
    await pedirCodigoContrasena(deps(), { alumna: clave.who, headers: clave.headers });
    await expect(confirmarCodigoDeHoy(deps(), { alumna: clave.who, sessionId: clave.sessionId, raw: { otp: lastCode() } })).rejects.toMatchObject({ field: 'otp' });
    expect(await faltaCodigo(db, clave.sessionId, clave.who.id)).toBe(true);
  });

  it('el código de Tu cuenta › Contraseña, bien escrito, también cuenta como probado', async () => {
    await conContrasena();
    const clave = await porContrasena();
    await pedirCodigoContrasena(deps(), { alumna: clave.who, headers: clave.headers });
    await confirmarCodigoContrasena(deps(), { alumna: clave.who, sessionId: clave.sessionId, raw: { otp: lastCode() } });
    expect(await faltaCodigo(db, clave.sessionId, clave.who.id)).toBe(false);
    await expect(pedirCambio(clave)).resolves.toBeUndefined();
  });

  it(`pedir el código respeta el tope de códigos por correo (${CODES_PER_EMAIL}) y lo dice con el texto de siempre`, async () => {
    await conContrasena();
    const clave = await porContrasena();
    const d = deps({ codigos: createCodeLimiter() });
    await db.delete(studentRateLimit); // sin contar los de entrar
    for (let i = 0; i < CODES_PER_EMAIL; i++) await pedirCodigoDeHoy(d, { alumna: clave.who, sessionId: clave.sessionId, headers: clave.headers });
    emailSpy.mockClear();
    await expect(pedirCodigoDeHoy(d, { alumna: clave.who, sessionId: clave.sessionId, headers: clave.headers })).rejects.toMatchObject({ message: 'Ya te mandamos varios códigos. Espera unos minutos y pide otro.' });
    expect(emailSpy).not.toHaveBeenCalled();
  });

  it('5 códigos por alumna, los mismos que el código de Tu cuenta › Contraseña', async () => {
    await conContrasena();
    const clave = await porContrasena();
    // Sin el tope por correo ni el de la IP: aquí solo cuenta el de la alumna.
    const d = deps({ codigos: { allow: () => true } });
    await db.delete(studentRateLimit);
    for (let i = 0; i < 3; i++) await pedirCodigoContrasena(d, { alumna: clave.who, headers: clave.headers });
    for (let i = 0; i < 2; i++) await pedirCodigoDeHoy(d, { alumna: clave.who, sessionId: clave.sessionId, headers: clave.headers });
    emailSpy.mockClear();
    await expect(pedirCodigoDeHoy(d, { alumna: clave.who, sessionId: clave.sessionId, headers: clave.headers })).rejects.toMatchObject({ message: 'Ya te mandamos varios códigos. Espera unos minutos y pide otro.' });
    await expect(pedirCodigoContrasena(d, { alumna: clave.who, headers: clave.headers })).rejects.toMatchObject({ message: 'Ya te mandamos varios códigos. Espera unos minutos y pide otro.' });
    expect(emailSpy).not.toHaveBeenCalled();
  });

  it(`${CODES_PER_IP} códigos por IP, contados con los de entrar desde esa IP`, async () => {
    await conContrasena();
    const clave = await porContrasena();
    const codigos = createCodeLimiter();
    const ip = clave.headers.get('x-real-ip')!;
    // Otros correos ya pidieron desde la misma IP todos los que caben.
    for (let i = 0; i < CODES_PER_IP; i++) expect(codigos.allow(`otra${i}@prueba.mx`, ip)).toBe(true);
    emailSpy.mockClear();
    await expect(pedirCodigoDeHoy(deps({ codigos }), { alumna: clave.who, sessionId: clave.sessionId, headers: clave.headers })).rejects.toMatchObject({ message: 'Ya te mandamos varios códigos. Espera unos minutos y pide otro.' });
    expect(emailSpy).not.toHaveBeenCalled();
    // Desde otra IP, sí.
    const otraIp = new Headers(clave.headers);
    otraIp.set('x-real-ip', '10.9.9.10');
    await expect(pedirCodigoDeHoy(deps({ codigos }), { alumna: clave.who, sessionId: clave.sessionId, headers: otraIp })).resolves.toBe(true);
  });

  it('si el correo no sale, lo dice (el servidor falló) y no anota el correo ni el código', async () => {
    await conContrasena();
    const clave = await porContrasena();
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    emailSpy.mockImplementationOnce(async () => {
      throw new Error(`no salió a ${VIEJO}`);
    });
    await expect(pedirCodigoDeHoy(deps(), { alumna: clave.who, sessionId: clave.sessionId, headers: clave.headers })).rejects.toMatchObject({ message: 'Algo falló de nuestro lado. Intenta de nuevo en un momento.' });
    const escrito = error.mock.calls.flat().map(String).join(' ');
    error.mockRestore();
    expect(escrito).not.toContain(VIEJO);
    expect(escrito).not.toMatch(/\b\d{6}\b/);
  });

  it('con la sesión que entró con código, cambiar el correo sigue como hoy, sin código de antes', async () => {
    await conContrasena();
    const codigo = await porCodigo();
    emailSpy.mockClear();
    await pedirCambio(codigo);
    expect(emailSpy.mock.calls.map((c) => c[0].to)).toEqual([NUEVO]);
  });
});
