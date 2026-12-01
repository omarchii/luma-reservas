import { inspect } from 'node:util';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { student } from '@/db/schema';
import { ALUMNA_AUTH_PATH, createAlumnaAuth, type AlumnaAuth } from '@/lib/alumna-auth';
import { UserFacingError } from '@/lib/errors';
import { GENERIC_ERROR } from '@/lib/messages';
import { createTestDb } from './helpers/db';

// La sesión es la de verdad (Better Auth sobre una base en memoria); solo se reemplazan los encabezados de Next.
const state = vi.hoisted(() => ({ cookie: '' }));
const emailSpy = vi.hoisted(() => vi.fn(async (msg: { to: string; text: string }) => { void msg; }));
vi.mock('server-only', () => ({}));
vi.mock('@/lib/email', () => ({ sendEmail: emailSpy }));
vi.mock('next/headers', () => ({ headers: async () => new Headers(state.cookie ? { cookie: state.cookie } : {}) }));
vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw new Error(`redirect:${to}`);
  },
}));

const BASE = 'http://reservas.localhost:3000';
const DATOS = { name: 'Sofía', lastName: 'Martínez', phone: '998 214 5530', birthDate: '1995-03-14' };
const g = globalThis as unknown as { __lumaDb?: Db; __lumaAlumnaAuth?: AlumnaAuth };

let db: Db;
let n = 0;

beforeAll(async () => {
  process.env.ALUMNA_HOST = 'reservas.localhost:3000';
});
afterAll(() => {
  g.__lumaDb = undefined;
  g.__lumaAlumnaAuth = undefined;
});

beforeEach(async () => {
  db = await createTestDb();
  g.__lumaDb = db;
  g.__lumaAlumnaAuth = createAlumnaAuth(db);
  state.cookie = '';
});

const { getAlumna, requireAlumna } = await import('@/lib/alumna/session');
const { runAlumnaAction, SESSION_CLOSED } = await import('@/lib/alumna/action');
const { saveProfileAction } = await import('@/app/alumna/_acciones/perfil');
const { entryStateAction } = await import('@/app/alumna/_acciones/entrada');

function post(path: string, body: unknown) {
  n += 1;
  return g.__lumaAlumnaAuth!.handler(
    new Request(`${BASE}${ALUMNA_AUTH_PATH}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: BASE, 'x-real-ip': `10.2.0.${(n % 250) + 1}` },
      body: JSON.stringify(body),
    }),
  );
}

/** Entra con un código, como en la pantalla, y deja su cookie para las siguientes «peticiones». */
async function enter(email = 'sofia@prueba.mx', extra: Record<string, unknown> = {}) {
  await post('/email-otp/send-verification-otp', { email, type: 'sign-in' });
  const otp = emailSpy.mock.calls.at(-1)![0].text.match(/\b\d{6}\b/)![0];
  const res = await post('/sign-in/email-otp', { email, otp, ...extra });
  expect(res.status).toBe(200);
  state.cookie = res.headers.get('set-cookie')!.split(';')[0];
  return (await db.select().from(student).where(eq(student.email, email)))[0].id;
}

function consoleSpies() {
  const spies = (['error', 'warn', 'log', 'info'] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => undefined));
  return {
    text: () => spies.flatMap((s) => s.mock.calls.flat()).map((a) => inspect(a, { depth: 5 })).join('\n'),
    restore: () => spies.forEach((s) => s.mockRestore()),
  };
}

describe('la alumna de la sesión', () => {
  it('sin sesión no hay nadie', async () => {
    expect(await getAlumna()).toBeNull();
    await expect(requireAlumna()).rejects.toThrow('redirect:/entrar');
  });

  it('con sesión la lee de la base, con el paso que le falta', async () => {
    const id = await enter();
    expect(await getAlumna()).toMatchObject({ id, email: 'sofia@prueba.mx', firstTime: { key: 'datos', n: 1, of: 2 } });
  });

  it('una cuenta desactivada deja de ser alguien en la siguiente petición, aunque su sesión siga en la base', async () => {
    const id = await enter();
    expect(await getAlumna()).not.toBeNull();
    await db.update(student).set({ active: false }).where(eq(student.id, id));
    expect(await getAlumna()).toBeNull();
    await expect(requireAlumna()).rejects.toThrow('redirect:/entrar');
    expect(await runAlumnaAction(async () => 'hecho', { allowIncomplete: true })).toEqual({ ok: false, message: SESSION_CLOSED });
    expect(await entryStateAction()).toBeNull();
  });

  it('mientras le falte un paso de la primera vez, las pantallas con cuenta la mandan a Entrar', async () => {
    await enter();
    await expect(requireAlumna()).rejects.toThrow('redirect:/entrar');
    expect(await saveProfileAction(DATOS)).toEqual({ ok: true, data: undefined });
    await expect(requireAlumna()).rejects.toThrow('redirect:/entrar'); // falta Conócete
    await db.update(student).set({ healthAskedAt: new Date() });
    expect(await requireAlumna()).toMatchObject({ name: 'Sofía', firstTime: null });
  });
});

describe('las acciones de la alumna', () => {
  it('sin sus datos completos solo corre la que los guarda', async () => {
    await enter();
    expect(await runAlumnaAction(async () => 'hecho')).toEqual({ ok: false, message: 'Primero completa tus datos.' });
    expect(await runAlumnaAction(async () => 'hecho', { allowIncomplete: true })).toEqual({ ok: true, data: 'hecho' });
  });

  it('un error para ella sale tal cual, con su campo', async () => {
    await enter();
    expect(await saveProfileAction({ ...DATOS, phone: '998 21' })).toEqual({ ok: false, message: 'Revisa tu celular: le faltan o le sobran números.', field: 'phone' });
    expect(await runAlumnaAction(async () => { throw new UserFacingError('Ya no hay lugar.', 'lugar'); }, { allowIncomplete: true })).toEqual({ ok: false, message: 'Ya no hay lugar.', field: 'lugar' });
  });

  it('si la base falla al guardar sus datos, al registro no llega nada de lo que escribió', async () => {
    await enter();
    // Una regla que rechaza su celular: la base responde con un error que trae la consulta y sus valores.
    await db.execute(sql`alter table student add constraint prueba_falla check (phone is distinct from '+52 998 214 5530')`);
    const out = consoleSpies();
    const res = await saveProfileAction(DATOS);
    const logged = out.text();
    out.restore();
    expect(res).toEqual({ ok: false, message: GENERIC_ERROR });
    expect(logged).toContain('datos personales');
    expect(logged).toContain('23514');
    for (const v of ['Sofía', 'Martínez', '998 214 5530', '1995-03-14', 'sofia@prueba.mx']) expect(logged).not.toContain(v);
  });

  it('con datos de salud, solo el tipo de error', async () => {
    await enter();
    const out = consoleSpies();
    const res = await runAlumnaAction(async () => { throw new Error('lesión de rodilla'); }, { allowIncomplete: true, sensitive: true });
    const logged = out.text();
    out.restore();
    expect(res).toEqual({ ok: false, message: GENERIC_ERROR });
    expect(logged).not.toContain('rodilla');
  });
});

describe('después de entrar', () => {
  it('dice qué paso le falta; con Google el nombre llega completo y se reparte', async () => {
    await enter('sofia@prueba.mx', { name: 'Sofía Martínez López' });
    expect(await entryStateAction()).toEqual({ step: { key: 'datos', name: 'Tus datos', n: 1, of: 2 }, email: 'sofia@prueba.mx', name: 'Sofía', lastName: 'Martínez López' });
  });

  it('sin sesión, nada', async () => {
    expect(await entryStateAction()).toBeNull();
  });
});
