import { randomUUID } from 'node:crypto';
import { like } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import type { Db } from '@/db';
import { student, studentRateLimit, studentSession, studentVerification, verification } from '@/db/schema';
import { insertMember } from '@/lib/accounts/service';
import { ALUMNA_AUTH_ERRORS, ALUMNA_AUTH_PATH, createAlumnaAuth, type AlumnaAuth } from '@/lib/alumna-auth';
import { createCodeLimiter } from '@/lib/alumna/code-limit';
import { pedirCodigoContrasena, type ContrasenaDeps } from '@/lib/alumna/contrasena';
import { marcarSinCodigo } from '@/lib/alumna/contrasena-base';
import { revisarDePrueba } from '@/lib/alumna/contrasena-filtrada';
import { createContrasenaLimites } from '@/lib/alumna/contrasena-limites';
import { confirmarCodigoDeHoy, createEmailChangeLimiter, pedirCodigoDeHoy, requestEmailChange } from '@/lib/alumna/email-change';
import { createAuth, type Auth } from '@/lib/auth';
import type { EmailMessage } from '@/lib/email/drivers';
import { ResendError } from '@/lib/email/fallas';
import { ENLACES_DEL_DIA } from '@/lib/messages';
import { syncCatalog } from '@/lib/permissions/service';
import { CODIGOS, CODIGOS_APARTE, ENLACES, apartarCodigoDeHoy, quedaEnlaceHoy, topeDeCodigo } from '@/lib/topes-correo';
import { createTestDb } from './helpers/db';

/*
 * Los topes de códigos y enlaces, por donde pasa cada uno. Ninguna respuesta dice si un correo tiene cuenta: se compara
 * entera (estado, cuerpo y encabezados) con una cuenta y sin ella, antes y después de cada tope.
 */

const emailSpy = vi.hoisted(() => vi.fn(async (msg: EmailMessage) => { void msg; }));
vi.mock('@/lib/email', () => ({ sendEmail: emailSpy }));

const BASE = 'http://localhost:3000';
const BASE_ALUMNA = 'http://reservas.localhost:3000';
const CON = 'sofia@prueba.mx';
const SIN = 'nadie@prueba.mx';

let db: Db;
let registro: MockInstance<typeof console.error>;
let n = 0;
beforeEach(async () => {
  vi.stubEnv('ALUMNA_HOST', 'reservas.localhost:3000');
  vi.stubEnv('BETTER_AUTH_URL', BASE);
  db = await createTestDb();
  emailSpy.mockReset();
  emailSpy.mockImplementation(async () => undefined);
  registro = vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  registro.mockRestore();
  vi.unstubAllEnvs();
});

/** Cada petición desde otra IP: el límite por IP es aparte. */
const pide = (auth: { handler(r: Request): Promise<Response> }, base: string, ruta: string, body: unknown) => {
  n += 1;
  return auth.handler(
    new Request(`${base}${ruta}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: base, 'x-real-ip': `10.8.${Math.floor(n / 250)}.${(n % 250) + 1}` },
      body: JSON.stringify(body),
    }),
  );
};
/** La respuesta entera, menos la fecha. */
const entera = async (r: Response) => ({ estado: r.status, texto: r.statusText, cuerpo: await r.text(), encabezados: [...r.headers].filter(([k]) => k !== 'date').sort() });
const anotado = () => registro.mock.calls.flat().map(String).join('\n');
const correosA = (to: string) => emailSpy.mock.calls.filter(([m]) => m.to === to).length;
const puedePedirCodigo = async (base: Parameters<typeof topeDeCodigo>[0], email: string, now?: Date) => (await topeDeCodigo(base, email, { now })) === null;
const codigoDeHoyLleno = async (...a: Parameters<typeof apartarCodigoDeHoy>) => (await apartarCodigoDeHoy(...a)).lleno;
const caido = () => new ResendError(503, 'internal_server_error', `no salió a ${CON}`);

describe('la alumna', () => {
  let auth: AlumnaAuth;
  const quien = { id: 'sofia', email: CON, name: 'Sofía' };
  beforeEach(async () => {
    // Sin el límite en memoria: aquí se prueban los de la base.
    auth = createAlumnaAuth(db, { codeLimiter: { allow: () => true } });
    await db.insert(student).values({ ...quien, lastName: '', emailVerified: true });
  });
  const codigo = (email: string) => pide(auth, BASE_ALUMNA, `${ALUMNA_AUTH_PATH}/email-otp/send-verification-otp`, { email, type: 'sign-in' });
  const deps = (): ContrasenaDeps => ({ auth, db, limites: createContrasenaLimites(), codigos: createCodeLimiter(), revisar: revisarDePrueba() });
  const entra = (email: string, otp: string) => pide(auth, BASE_ALUMNA, `${ALUMNA_AUTH_PATH}/sign-in/email-otp`, { email, otp });
  const numero = (i: number) => emailSpy.mock.calls[i][0].text.match(/\b\d{6}\b/)![0];
  /** Cuántos van de los topes del día de todas. */
  const van = async () => Object.fromEntries((await db.select().from(studentRateLimit).where(like(studentRateLimit.key, 'correo:codigo:%'))).filter((f) => /todas|sin-cuenta/.test(f.key)).map((f) => [f.key.split(':')[2], f.count]));
  const rechazado = () => new ResendError(429, 'daily_quota_exceeded', `para ${CON}`);
  const llenar = async (tipo: string, veces: number) => {
    for (let i = 0; i < veces; i++) await codigoDeHoyLleno(db, tipo, `llena${i}@prueba.mx`);
  };
  const gastar = async (email: string) => {
    while (await puedePedirCodigo(db, email));
  };
  const muchos = { message: 'Ya te mandamos varios códigos. Espera unos minutos y pide otro.' };
  const delDia = { message: expect.stringMatching(/^Ya te mandamos varios códigos hoy\. Pide otro (mañana, )?después de las 7:00 PM\.$/) };
  /** Los 10 del día de ese correo, con los de 15 minutos ya vencidos. */
  const gastarElDia = async (email: string) => {
    for (let i = 0; i < CODIGOS.porCorreoAlDia; i++) {
      await topeDeCodigo(db, email);
      await db.update(studentRateLimit).set({ lastRequest: 0 }).where(like(studentRateLimit.key, 'correo:codigo:15min:%'));
    }
  };

  it('el tope del día tiene su código y dice a qué hora se renueva, igual con cuenta y sin ella', async () => {
    await gastarElDia(CON);
    await gastarElDia(SIN);
    const con = await entera(await codigo(CON));
    expect(con.estado).toBe(429);
    expect(JSON.parse(con.cuerpo)).toEqual({ code: 'CODIGOS_DEL_DIA', ...delDia });
    expect(await entera(await codigo(SIN))).toEqual(con);
    expect(emailSpy).not.toHaveBeenCalled();
  });

  it('con los de una conexión llenos: el mismo aviso con cuenta y sin ella, en cada camino que pide un código; otra conexión sigue', async () => {
    const LLENA = '10.7.7.7';
    const aviso = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    for (let i = 0; i < CODIGOS_APARTE.porConexionAlDia; i++) await topeDeCodigo(db, `llena${i}@prueba.mx`, { ip: LLENA });
    const desde = (ip: string, email: string) =>
      auth.handler(new Request(`${BASE_ALUMNA}${ALUMNA_AUTH_PATH}/email-otp/send-verification-otp`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: BASE_ALUMNA, 'x-real-ip': ip }, body: JSON.stringify({ email, type: 'sign-in' }) }));
    const con = await entera(await desde(LLENA, CON));
    expect(con.estado).toBe(429);
    expect(JSON.parse(con.cuerpo)).toEqual({ code: 'CODIGOS_DEL_DIA', ...delDia });
    expect(await entera(await desde(LLENA, SIN))).toEqual(con);
    const headers = new Headers({ 'x-real-ip': LLENA });
    await expect(pedirCodigoContrasena(deps(), { alumna: quien, headers })).rejects.toMatchObject(delDia);
    await expect(requestEmailChange(auth, db, createEmailChangeLimiter(), { who: quien, sessionId: 'x', raw: { newEmail: 'nuevo@prueba.mx' }, headers })).rejects.toMatchObject(delDia);
    await db.insert(studentSession).values({ id: 'con-contrasena', token: 't', userId: quien.id, expiresAt: new Date(Date.now() + 60 * 60_000) });
    await marcarSinCodigo(db, 'con-contrasena', quien.id);
    await expect(pedirCodigoDeHoy(deps(), { alumna: quien, sessionId: 'con-contrasena', headers })).rejects.toMatchObject(delDia);
    expect(emailSpy).not.toHaveBeenCalled();
    // Como aviso, no como error: no manda un correo de alerta. Sin la IP ni el correo.
    const avisos = aviso.mock.calls.flat().map(String).join('\n');
    aviso.mockRestore();
    expect(avisos).toContain('se llenó el tope del día de una conexión');
    expect(avisos).toContain('reservas.lumapilates.mx');
    expect(avisos + anotado()).not.toMatch(/10\.7\.7\.7|prueba\.mx/);
    expect(anotado()).not.toContain('de una conexión');
    await desde('10.7.7.8', SIN);
    expect(correosA(SIN)).toBe(1);
  });

  it('con el límite en memoria lleno y también el del día, dice el del día', async () => {
    await gastarElDia(CON);
    await gastarElDia(SIN);
    auth = createAlumnaAuth(db, { codeLimiter: { allow: () => false } });
    const con = await entera(await codigo(CON));
    expect(JSON.parse(con.cuerpo).code).toBe('CODIGOS_DEL_DIA');
    expect(await entera(await codigo(SIN))).toEqual(con);
    const otro = await entera(await codigo('otra@prueba.mx'));
    expect(JSON.parse(otro.cuerpo).code).toBe(ALUMNA_AUTH_ERRORS.tooManyCodes);
  });

  it('el tope por correo sobrevive a un despliegue y contesta igual con cuenta y sin ella', async () => {
    for (let i = 0; i < CODIGOS.porCorreo15Min; i++) {
      const con = await entera(await codigo(CON));
      expect(con.estado).toBe(200);
      expect(await entera(await codigo(SIN))).toEqual(con);
    }
    auth = createAlumnaAuth(db);
    const con = await entera(await codigo(CON));
    expect(con.estado).toBe(429);
    expect(JSON.parse(con.cuerpo).code).toBe(ALUMNA_AUTH_ERRORS.tooManyCodes);
    expect(await entera(await codigo(SIN))).toEqual(con);
    expect(emailSpy).toHaveBeenCalledTimes(2 * CODIGOS.porCorreo15Min);
  });

  it('con los de correos sin cuenta llenos, a ese no le llega y a la alumna sí; la respuesta es la misma', async () => {
    const antes = await entera(await codigo(CON));
    await llenar('sign-in', CODIGOS.sinCuentaAlDia);
    const sin = await entera(await codigo(SIN));
    const con = await entera(await codigo(CON));
    expect(sin).toEqual(antes);
    expect(con).toEqual(antes);
    expect(correosA(SIN)).toBe(0);
    expect(correosA(CON)).toBe(2);
    expect(anotado()).toContain('[correo]');
    expect(anotado()).not.toContain(SIN);
  });

  it('con los del día llenos no sale ninguno y lo dice, igual con cuenta y sin ella', async () => {
    await llenar('change-email', CODIGOS.alDia);
    const con = await entera(await codigo(CON));
    expect(JSON.parse(con.cuerpo).code).toBe(ALUMNA_AUTH_ERRORS.mailDown);
    expect(await entera(await codigo(SIN))).toEqual(con);
    expect(emailSpy).not.toHaveBeenCalled();
    expect(anotado()).toContain('[correo]');
    expect(anotado()).not.toMatch(/prueba\.mx/);
  });

  it('el que Resend rechaza no gasta de los del día, con cuenta y sin ella; el tope de su correo sí cuenta', async () => {
    emailSpy.mockRejectedValue(rechazado());
    for (const email of [CON, SIN]) for (let i = 0; i < CODIGOS.porCorreo15Min; i++) expect((await codigo(email)).status).toBe(200);
    expect(await van()).toEqual({ todas: 0, 'sin-cuenta': 0 });
    expect((await codigo(CON)).status).toBe(429);
  });

  it('el que se quedó sin respuesta sí gasta: pudo haber salido', async () => {
    emailSpy.mockRejectedValue(Object.assign(new Error('tarde'), { name: 'TimeoutError', cause: undefined }));
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    try {
      const r = codigo(CON);
      await vi.waitFor(async () => {
        await vi.advanceTimersByTimeAsync(30_000);
        expect(emailSpy).toHaveBeenCalledTimes(4);
      });
      expect((await r).status).toBe(200);
    } finally {
      vi.useRealTimers();
    }
    expect(await van()).toEqual({ todas: 1 });
  });

  it('«Reenviar» que no sale: el código que ya le llegó sigue sirviendo', async () => {
    await codigo(CON);
    emailSpy.mockRejectedValueOnce(rechazado());
    await codigo(CON);
    expect((await entra(CON, numero(0))).status).toBe(200);
  });

  it('«Reenviar» que ya no cupo en los del día: el que ya le llegó sigue sirviendo', async () => {
    await codigo(SIN);
    await llenar('sign-in', CODIGOS.sinCuentaAlDia);
    await codigo(SIN);
    expect(correosA(SIN)).toBe(1);
    expect((await entra(SIN, numero(0))).status).toBe(200);
  });

  it('si no tenía otro, el que no salió se queda guardado, con cuenta y sin ella', async () => {
    await llenar('sign-in', CODIGOS.sinCuentaAlDia);
    emailSpy.mockRejectedValue(rechazado());
    await codigo(SIN);
    await codigo(CON);
    expect((await db.select().from(studentVerification)).map((v) => v.identifier).sort()).toEqual([`sign-in-otp-${SIN}`, `sign-in-otp-${CON}`].sort());
  });

  it('dos «Reenviar» seguidos y ninguno sale: el primero, que sí le llegó, sigue sirviendo', async () => {
    await codigo(CON);
    emailSpy.mockRejectedValueOnce(caido());
    const segundo = codigo(CON);
    await vi.waitFor(() => expect(emailSpy).toHaveBeenCalledTimes(2));
    emailSpy.mockRejectedValueOnce(rechazado());
    await codigo(CON);
    await segundo;
    expect(emailSpy).toHaveBeenCalledTimes(3);
    expect((await entra(CON, numero(0))).status).toBe(200);
  });

  it('«Reenviar» que sí sale: el nuevo sirve y el anterior ya no', async () => {
    await codigo(CON);
    await codigo(CON);
    expect((await entra(CON, numero(0))).status).not.toBe(200);
    expect((await entra(CON, numero(1))).status).toBe(200);
  });

  describe('ya dentro', () => {
    const headers = new Headers({ 'x-real-ip': '10.9.9.9' });

    it('el código para la contraseña: el tope del correo, con el error de siempre', async () => {
      await gastar(CON);
      await expect(pedirCodigoContrasena(deps(), { alumna: quien, headers })).rejects.toMatchObject(muchos);
      expect(emailSpy).not.toHaveBeenCalled();
    });

    it('el tope del día, con su texto: contraseña, correo de hoy y correo nuevo', async () => {
      await marcarSinCodigo(db, 's1', quien.id);
      await gastarElDia(CON);
      await gastarElDia('nuevo@prueba.mx');
      await expect(pedirCodigoContrasena(deps(), { alumna: quien, headers })).rejects.toMatchObject(delDia);
      await expect(pedirCodigoDeHoy(deps(), { alumna: quien, sessionId: 's1', headers })).rejects.toMatchObject(delDia);
      await expect(requestEmailChange(auth, db, createEmailChangeLimiter(), { who: quien, sessionId: 's2', raw: { newEmail: 'nuevo@prueba.mx' }, headers })).rejects.toMatchObject({ ...delDia, field: 'newEmail' });
      expect(emailSpy).not.toHaveBeenCalled();
    });

    it('cambiar el correo: cuenta el correo nuevo', async () => {
      await gastar('nuevo@prueba.mx');
      const pedir = (newEmail: string) => requestEmailChange(auth, db, createEmailChangeLimiter(), { who: quien, sessionId: 's1', raw: { newEmail }, headers });
      await expect(pedir('nuevo@prueba.mx')).rejects.toMatchObject({ ...muchos, field: 'newEmail' });
      // Otro correo nuevo pasa el tope (y aquí se detiene porque la prueba no trae sesión).
      await expect(pedir('otro@prueba.mx')).rejects.toMatchObject({ statusCode: 401 });
    });

    describe('el código al correo de hoy', () => {
      const pedir = () => pedirCodigoDeHoy(deps(), { alumna: quien, sessionId: 's1', headers });
      const codigosVivos = async () => (await db.select().from(studentVerification)).filter((v) => v.identifier.startsWith('email-verification-otp-')).length;
      beforeEach(async () => {
        await marcarSinCodigo(db, 's1', quien.id);
      });

      it('el tope del correo, con el error de siempre', async () => {
        await gastar(CON);
        await expect(pedir()).rejects.toMatchObject(muchos);
        expect(emailSpy).not.toHaveBeenCalled();
      });

      it('con los del día llenos dice que hoy no salen, y el código que ya tenía sigue vivo', async () => {
        expect(await pedir()).toBe(true);
        await llenar('change-email', CODIGOS.alDia);
        await expect(pedir()).rejects.toMatchObject({ message: 'Hoy los correos no están saliendo. Inténtalo más tarde.' });
        expect(emailSpy).toHaveBeenCalledTimes(1);
        expect(await codigosVivos()).toBe(1);
        expect(anotado()).toContain('[correo]');
        expect(anotado()).not.toContain(CON);
      });

      it('si Resend rechaza el nuevo, no gasta de los del día y el que ya le llegó sigue sirviendo', async () => {
        await pedir();
        emailSpy.mockRejectedValueOnce(rechazado());
        await expect(pedir()).rejects.toMatchObject({ message: expect.any(String) });
        expect(await van()).toEqual({ todas: 1 });
        expect(await codigosVivos()).toBe(1);
        await confirmarCodigoDeHoy(deps(), { alumna: quien, sessionId: 's1', raw: { otp: numero(0) } });
      });

      it('si el nuevo sale, el anterior ya no sirve; al confirmar no queda ninguno', async () => {
        await pedir();
        await pedir();
        await expect(confirmarCodigoDeHoy(deps(), { alumna: quien, sessionId: 's1', raw: { otp: numero(0) } })).rejects.toMatchObject({ field: 'otp' });
        await confirmarCodigoDeHoy(deps(), { alumna: quien, sessionId: 's1', raw: { otp: numero(1) } });
        expect(await codigosVivos()).toBe(0);
      });

      it('una falla pasajera se reintenta con ella esperando', async () => {
        emailSpy.mockRejectedValueOnce(caido());
        expect(await pedir()).toBe(true);
        expect(emailSpy).toHaveBeenCalledTimes(2);
        expect(emailSpy.mock.calls[1]).toEqual(emailSpy.mock.calls[0]);
      });
    });
  });

  it('un código viejo que se estaba reintentando no llega después del nuevo', async () => {
    emailSpy.mockRejectedValueOnce(caido());
    const primero = codigo(CON);
    await vi.waitFor(() => expect(emailSpy).toHaveBeenCalledTimes(1));
    expect((await codigo(CON)).status).toBe(200);
    expect((await primero).status).toBe(200); // esperó su reintento y ya no lo hizo
    expect(emailSpy).toHaveBeenCalledTimes(2);
    expect(emailSpy.mock.calls[1][0].text).not.toBe(emailSpy.mock.calls[0][0].text);
    expect(anotado()).toBe('');
  });
});

describe('«Olvidé mi contraseña» del equipo', () => {
  let auth: Auth;
  beforeEach(async () => {
    await syncCatalog(db);
    auth = createAuth(db);
    await insertMember(db, { name: 'Sofía', email: CON, role: 'coach' }, null);
  });
  const enlace = (email: string, a = auth) => pide(a, BASE, '/api/auth/request-password-reset', { email, redirectTo: '/poner-contrasena' });

  it('el tope por correo contesta 429 con su código, igual con cuenta y sin ella', async () => {
    for (let i = 0; i < ENLACES.porCorreoPorHora; i++) {
      const con = await entera(await enlace(CON));
      expect(con.estado).toBe(200);
      expect(await entera(await enlace(SIN))).toEqual(con);
    }
    const con = await entera(await enlace(CON));
    expect(con.estado).toBe(429);
    expect(JSON.parse(con.cuerpo).code).toBe(ENLACES_DEL_DIA);
    expect(await entera(await enlace(SIN))).toEqual(con);
    expect(emailSpy).toHaveBeenCalledTimes(ENLACES.porCorreoPorHora);
  });

  it('solo gastan de los del día los que se mandan; al llenarse no sale, no queda el enlace y la respuesta es la misma', async () => {
    const antes = await entera(await enlace(SIN));
    for (let i = 0; i < ENLACES.alDia; i++) expect(await quedaEnlaceHoy(db)).toBe(true);
    expect(await entera(await enlace(CON))).toEqual(antes);
    expect(await entera(await enlace(SIN))).toEqual(antes);
    expect(emailSpy).not.toHaveBeenCalled();
    expect(await db.select().from(verification)).toEqual([]);
    expect(anotado()).toContain('[correo]');
    expect(anotado()).not.toContain(CON);
  });

  it('una falla pasajera se reintenta', async () => {
    emailSpy.mockRejectedValueOnce(caido());
    expect((await enlace(CON)).status).toBe(200);
    expect(emailSpy).toHaveBeenCalledTimes(2);
    expect(await db.select().from(verification)).toHaveLength(1);
  });

  it('en producción contesta sin esperar al correo: tarda lo mismo con cuenta y sin ella', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('BETTER_AUTH_SECRET', randomUUID() + randomUUID());
    let salir = () => {};
    emailSpy.mockImplementation(() => new Promise<void>((listo) => { salir = listo; }));
    const deProduccion = createAuth(db);
    expect((await enlace(CON, deProduccion)).status).toBe(200);
    await vi.waitFor(() => expect(emailSpy).toHaveBeenCalledTimes(1));
    salir();
  });
});

it('las filas de los topes no llevan el correo', async () => {
  await puedePedirCodigo(db, CON);
  expect(JSON.stringify(await db.select().from(studentRateLimit))).not.toContain('sofia');
});
