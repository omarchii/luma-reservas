import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import type { Db } from '@/db';
import { student, studentRateLimit, studentVerification, verification } from '@/db/schema';
import { insertMember } from '@/lib/accounts/service';
import { ALUMNA_AUTH_ERRORS, ALUMNA_AUTH_PATH, createAlumnaAuth, type AlumnaAuth } from '@/lib/alumna-auth';
import { createCodeLimiter } from '@/lib/alumna/code-limit';
import { pedirCodigoContrasena, type ContrasenaDeps } from '@/lib/alumna/contrasena';
import { marcarSinCodigo } from '@/lib/alumna/contrasena-base';
import { revisarDePrueba } from '@/lib/alumna/contrasena-filtrada';
import { createContrasenaLimites } from '@/lib/alumna/contrasena-limites';
import { createEmailChangeLimiter, pedirCodigoDeHoy, requestEmailChange } from '@/lib/alumna/email-change';
import { createAuth, ENLACES_DEL_DIA, type Auth } from '@/lib/auth';
import type { EmailMessage } from '@/lib/email/drivers';
import { ResendError } from '@/lib/email/fallas';
import { syncCatalog } from '@/lib/permissions/service';
import { CODIGOS, ENLACES, codigoDeHoyLleno, puedePedirCodigo, quedaEnlaceHoy } from '@/lib/topes-correo';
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
const caido = () => new ResendError(503, null, `no salió a ${CON}`);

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
  const llenar = async (tipo: string, veces: number) => {
    for (let i = 0; i < veces; i++) await codigoDeHoyLleno(db, tipo, `llena${i}@prueba.mx`);
  };
  const gastar = async (email: string) => {
    while (await puedePedirCodigo(db, email));
  };
  const muchos = { message: 'Ya te mandamos varios códigos. Espera unos minutos y pide otro.' };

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

  describe('ya dentro', () => {
    const headers = new Headers({ 'x-real-ip': '10.9.9.9' });

    it('el código para la contraseña: el tope del correo, con el error de siempre', async () => {
      await gastar(CON);
      await expect(pedirCodigoContrasena(deps(), { alumna: quien, headers })).rejects.toMatchObject(muchos);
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
