import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import type { Db } from '@/db';
import { rateLimit, student, studentRateLimit, studentVerification, systemState, verification } from '@/db/schema';
import { insertMember } from '@/lib/accounts/service';
import { ALUMNA_AUTH_PATH, createAlumnaAuth, type AlumnaAuth } from '@/lib/alumna-auth';
import { pedirCodigoContrasena, revisarCorreoNuevo, type ContrasenaDeps } from '@/lib/alumna/contrasena';
import { marcarSinCodigo } from '@/lib/alumna/contrasena-base';
import { revisarDePrueba } from '@/lib/alumna/contrasena-filtrada';
import { createContrasenaLimites } from '@/lib/alumna/contrasena-limites';
import { pedirCodigoDeHoy, requestEmailChange } from '@/lib/alumna/email-change';
import { createAuth, type Auth } from '@/lib/auth';
import { anotarRespuesta } from '@/lib/email/cupo';
import type { EmailMessage } from '@/lib/email/drivers';
import { ResendError } from '@/lib/email/fallas';
import { CORREOS_NO_SALEN } from '@/lib/messages';
import { syncCatalog } from '@/lib/permissions/service';
import { createTestDb } from './helpers/db';

/*
 * «Hoy los correos no están saliendo»: el aviso depende del envío en general. La respuesta entera (estado, cuerpo y
 * encabezados) es la misma para cualquier correo, no manda nada y no gasta los topes.
 */

const emailSpy = vi.hoisted(() => vi.fn(async (msg: EmailMessage) => { void msg; }));
vi.mock('@/lib/email', () => ({ sendEmail: emailSpy }));

const BASE = 'http://localhost:3000';
const BASE_ALUMNA = 'http://reservas.localhost:3000';
const CON = 'sofia@prueba.mx';
const EN_PAUSA = 'pausa@prueba.mx';
const SIN = 'nadie@prueba.mx';
const TARDE = { message: 'Hoy los correos no están saliendo. Inténtalo más tarde.' };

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

const pide = (auth: { handler(r: Request): Promise<Response> }, base: string, ruta: string, body: unknown) => {
  n += 1;
  return auth.handler(
    new Request(`${base}${ruta}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: base, 'x-real-ip': `10.7.0.${n}` },
      body: JSON.stringify(body),
    }),
  );
};
const entera = async (r: Response) => ({ estado: r.status, texto: r.statusText, cuerpo: await r.text(), encabezados: [...r.headers].filter(([k]) => k !== 'date').sort() });
const noSalen = () => anotarRespuesta(db, { a: new Date(), usados: null, falla: 'cuenta' });
/** La lectura del estado falla (y solo esa). */
const sinPoderLeer = () => {
  const select = db.select.bind(db);
  return vi.spyOn(db, 'select').mockImplementation(((campos: never) => {
    const q = select(campos);
    const from = q.from.bind(q);
    q.from = ((t: never) => {
      if (t === (systemState as never)) throw new Error('la base no contesta');
      return from(t);
    }) as never;
    return q;
  }) as never);
};

describe('la alumna', () => {
  let auth: AlumnaAuth;
  const quien = { id: 'sofia', email: CON, name: 'Sofía' };
  const headers = new Headers({ 'x-real-ip': '10.9.9.9' });
  const permite = vi.fn(() => true);
  beforeEach(async () => {
    permite.mockClear();
    auth = createAlumnaAuth(db, { codeLimiter: { allow: permite } });
    await db.insert(student).values([
      { ...quien, lastName: '', emailVerified: true },
      { id: 'pausa', email: EN_PAUSA, name: 'Ana', lastName: '', emailVerified: true, active: false },
    ]);
  });
  const codigo = (email: string) => pide(auth, BASE_ALUMNA, `${ALUMNA_AUTH_PATH}/email-otp/send-verification-otp`, { email, type: 'sign-in' });
  const limites = () => createContrasenaLimites();
  const deps = (l = limites()): ContrasenaDeps => ({ auth, db, limites: l, codigos: { allow: permite }, revisar: revisarDePrueba() });
  const topes = async () => (await db.select().from(studentRateLimit)).filter((f) => f.key.startsWith('correo:'));

  it('al pedir el código contesta lo mismo con cuenta, en pausa y sin cuenta, sin mandar nada ni gastar los topes', async () => {
    await noSalen();
    const con = await entera(await codigo(CON));
    expect(con.estado).toBe(503);
    expect(JSON.parse(con.cuerpo).code).toBe(CORREOS_NO_SALEN);
    expect(await entera(await codigo(SIN))).toEqual(con);
    expect(await entera(await codigo(EN_PAUSA))).toEqual(con);
    expect(emailSpy).not.toHaveBeenCalled();
    expect(permite).not.toHaveBeenCalled();
    expect(await topes()).toEqual([]);
    expect(await db.select().from(studentVerification)).toEqual([]);
    const anotado = registro.mock.calls.flat().map(String).join('\n');
    expect(anotado).toContain('[correo]');
    expect(anotado).not.toMatch(/prueba\.mx/);
  });

  it('recorre lo mismo para cualquier correo: no llega a leer las cuentas', async () => {
    await noSalen();
    const leidas: unknown[] = [];
    const select = db.select.bind(db);
    const espia = vi.spyOn(db, 'select').mockImplementation(((campos: never) => {
      const q = select(campos);
      const from = q.from.bind(q);
      q.from = ((t: never) => (leidas.push(t), from(t))) as never;
      return q;
    }) as never);
    await codigo(CON);
    await codigo(SIN);
    espia.mockRestore();
    expect(leidas).toContain(systemState);
    expect(leidas).not.toContain(student);
  });

  it('si no se puede leer el estado, sigue como siempre', async () => {
    await noSalen();
    const espia = sinPoderLeer();
    expect((await codigo(CON)).status).toBe(200);
    espia.mockRestore();
    expect(emailSpy).toHaveBeenCalledTimes(1);
  });

  it('cuando vuelven a salir, el código sale', async () => {
    await noSalen();
    await anotarRespuesta(db, { a: new Date(Date.now() + 1000), usados: 3, falla: null });
    expect((await codigo(CON)).status).toBe(200);
    expect(emailSpy).toHaveBeenCalledTimes(1);
  });

  it('«Crea tu cuenta», paso 1: lo dice antes de mirar la cuenta y sin gastar el límite', async () => {
    await noSalen();
    const l = limites();
    const gasta = vi.spyOn(l, 'correoNuevo');
    for (const email of [CON, SIN, EN_PAUSA]) expect(await revisarCorreoNuevo(deps(l), { raw: { email }, headers })).toBe('no-salen');
    expect(gasta).not.toHaveBeenCalled();
    // Mal escrito, el de siempre.
    await expect(revisarCorreoNuevo(deps(l), { raw: { email: 'sofia@' }, headers })).rejects.toMatchObject({ field: 'email' });
  });

  it('Tu cuenta › Contraseña: el aviso, sin gastar los topes', async () => {
    await noSalen();
    const l = limites();
    const gasta = vi.spyOn(l, 'pedirCodigo');
    await expect(pedirCodigoContrasena(deps(l), { alumna: quien, headers })).rejects.toMatchObject(TARDE);
    expect(gasta).not.toHaveBeenCalled();
    expect(await topes()).toEqual([]);
    expect(emailSpy).not.toHaveBeenCalled();
  });

  it('el código al correo nuevo: el aviso bajo el campo, igual si ese correo ya tiene cuenta', async () => {
    await noSalen();
    const allow = vi.fn(() => true);
    const pedir = (newEmail: string) => requestEmailChange(auth, db, { allow }, { who: quien, sessionId: 's1', raw: { newEmail }, headers });
    await expect(pedir(SIN)).rejects.toMatchObject({ ...TARDE, field: 'newEmail' });
    await expect(pedir(EN_PAUSA)).rejects.toMatchObject({ ...TARDE, field: 'newEmail' });
    expect(allow).not.toHaveBeenCalled();
    expect(await topes()).toEqual([]);
  });

  describe('el código al correo de hoy', () => {
    const pedir = (l = limites()) => pedirCodigoDeHoy(deps(l), { alumna: quien, sessionId: 's1', headers });
    beforeEach(() => marcarSinCodigo(db, 's1', quien.id));

    it('el aviso, sin gastar los topes y sin anular el que ya tenía', async () => {
      expect(await pedir()).toBe(true);
      const [antes, vivos] = [await topes(), await db.select().from(studentVerification)];
      await noSalen();
      const l = limites();
      const gasta = vi.spyOn(l, 'pedirCodigo');
      await expect(pedir(l)).rejects.toMatchObject(TARDE);
      expect(gasta).not.toHaveBeenCalled();
      expect(await topes()).toEqual(antes);
      expect(await db.select().from(studentVerification)).toEqual(vivos);
      expect(emailSpy).toHaveBeenCalledTimes(1);
    });

    it('falla al mandarlo por el cupo o la cuenta: el aviso, aunque el estado todavía no se haya guardado; si es otra cosa, el error de siempre', async () => {
      for (const err of [new ResendError(403, 'validation_error', 'no'), new ResendError(429, 'daily_quota_exceeded', 'no')]) {
        emailSpy.mockRejectedValueOnce(err);
        await expect(pedir()).rejects.toMatchObject(TARDE);
        expect(await db.select().from(systemState).where(eq(systemState.key, 'correo.salida'))).toEqual([]);
      }
      emailSpy.mockRejectedValueOnce(new ResendError(422, 'validation_error', 'no'));
      await expect(pedir()).rejects.toMatchObject({ message: 'Algo falló de nuestro lado. Intenta de nuevo en un momento.' });
    });
  });
});

describe('«Olvidé mi contraseña» del equipo', () => {
  let auth: Auth;
  beforeEach(async () => {
    await syncCatalog(db);
    auth = createAuth(db);
    await insertMember(db, { name: 'Sofía', email: CON, role: 'coach' }, null);
  });
  const enlace = (email: string) => pide(auth, BASE, '/api/auth/request-password-reset', { email, redirectTo: '/poner-contrasena' });

  it('contesta lo mismo con cuenta y sin ella, sin mandar nada, sin enlace y sin gastar los topes', async () => {
    await noSalen();
    const con = await entera(await enlace(CON));
    expect(con.estado).toBe(503);
    expect(JSON.parse(con.cuerpo).code).toBe(CORREOS_NO_SALEN);
    expect(await entera(await enlace(SIN))).toEqual(con);
    expect(emailSpy).not.toHaveBeenCalled();
    expect(await db.select().from(verification)).toEqual([]);
    expect((await db.select().from(rateLimit)).filter((f) => f.key.startsWith('correo:'))).toEqual([]);
  });

  it('si no se puede leer el estado, sigue como siempre', async () => {
    await noSalen();
    const espia = sinPoderLeer();
    expect((await enlace(CON)).status).toBe(200);
    espia.mockRestore();
    expect(emailSpy).toHaveBeenCalledTimes(1);
  });
});
