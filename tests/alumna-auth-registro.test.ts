import { inspect } from 'node:util';
import { APIError } from 'better-auth/api';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { studentAccount, studentSession } from '@/db/schema';
import { ALUMNA_AUTH_PATH, createAlumnaAuth, type AlumnaAuth } from '@/lib/alumna-auth';
import { createTestDb } from './helpers/db';

/*
 * Lo que la app de la alumna escribe en el registro del servidor cuando una petición por HTTP falla (spec, §4 y §12):
 * solo el tipo de error, su estado y su código, nunca el correo ni la consulta. También por `auth.fetch`.
 */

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
});

const pedido = (path: string, body: unknown) =>
  new Request(`${BASE}${ALUMNA_AUTH_PATH}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: BASE, 'x-real-ip': `10.7.0.${(++n % 250) + 1}` },
    body: JSON.stringify(body),
  });
const lastCode = () => emailSpy.mock.calls.at(-1)![0].text.match(/\b\d{6}\b/)![0];

/** Una alumna (nace por código) con contraseña, hecha con el hasheador de Better Auth. */
async function conContrasena(email: string, password: string) {
  await auth.handler(pedido('/email-otp/send-verification-otp', { email, type: 'sign-in' }));
  const res = await auth.handler(pedido('/sign-in/email-otp', { email, otp: lastCode() }));
  const cookie = res.headers.get('set-cookie')!.split(';')[0];
  const s = (await auth.api.getSession({ headers: new Headers({ cookie }) }))!;
  const hash = await (await auth.$context).password.hash(password);
  await db.insert(studentAccount).values({ id: `cred-${s.user.id}`, accountId: s.user.id, providerId: 'credential', userId: s.user.id, password: hash });
}

/** La misma base, pero `metodo` truena con `error` (con `tabla`, solo sobre esa tabla). */
const conFalla = (metodo: 'select' | 'insert', error: unknown, tabla?: unknown) =>
  new Proxy(db, {
    get(t, p, r) {
      const real = Reflect.get(t, p, r) as unknown;
      if (p !== metodo || typeof real !== 'function') return real;
      return (...args: unknown[]) => {
        if (tabla === undefined || args[0] === tabla) throw error;
        return (real as (...a: unknown[]) => unknown).apply(t, args);
      };
    },
  }) as Db;

async function registroDe(fn: () => Promise<void>) {
  const spies = (['error', 'warn', 'log', 'info', 'debug'] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => undefined));
  try {
    await fn();
    return spies.flatMap((s) => s.mock.calls.flat()).map((a) => (typeof a === 'string' ? a : inspect(a, { depth: 6 }))).join('\n');
  } finally {
    spies.forEach((s) => s.mockRestore());
  }
}

const errorDeLaBase = () => Object.assign(new Error('Failed query: select … where email = $1\nparams: sofia@prueba.mx'), { name: 'DrizzleQueryError', cause: { code: '55P03' } });

describe('el registro cuando una petición de la alumna falla', () => {
  it('un APIError 500 de la ruta se anota con su tipo, su estado y su código, sin el mensaje', async () => {
    await conContrasena('sofia@prueba.mx', 'Reformer2026');
    const rota = createAlumnaAuth(conFalla('insert', new APIError('INTERNAL_SERVER_ERROR', { code: 'FALLO_DE_PRUEBA', message: 'no se creó la sesión de sofia@prueba.mx' }), studentSession));
    let estado = 0;
    const anotado = await registroDe(async () => {
      estado = (await rota.handler(pedido('/sign-in/email', { email: 'sofia@prueba.mx', password: 'Reformer2026' }))).status;
    });
    expect(estado).toBe(500);
    expect(anotado).toContain('APIError INTERNAL_SERVER_ERROR FALLO_DE_PRUEBA');
    expect(anotado).not.toContain('sofia@');
  });

  it('por `auth.fetch` también: un error de la base da 500 y no deja el correo en el registro', async () => {
    const rota = createAlumnaAuth(conFalla('select', errorDeLaBase()));
    let estado = 0;
    const anotado = await registroDe(async () => {
      estado = (await rota.fetch(pedido('/sign-in/email', { email: 'sofia@prueba.mx', password: 'Reformer2026' }))).status;
    });
    expect(estado).toBe(500);
    expect(anotado).toContain('DrizzleQueryError 55P03');
    expect(anotado).not.toContain('sofia@');
  });
});
