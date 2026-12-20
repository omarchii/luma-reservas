import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { studentAccount, studentSession } from '@/db/schema';
import { makeStudent } from './helpers/booking';
import { createTestDb } from './helpers/db';

// La alumna sale de la sesión (getAlumna), nunca de lo que mande el navegador.
const state = vi.hoisted(() => ({ alumna: null as null | { id: string }, sesion: null as null | string }));
vi.mock('server-only', () => ({}));
vi.mock('next/headers', () => ({ headers: async () => new Headers() }));
vi.mock('@/lib/alumna/session', () => ({ getAlumna: async () => state.alumna, alumnaSessionId: async () => state.sesion }));

const g = globalThis as unknown as { __lumaDb?: Db };
const { yaTieneContrasenaAction } = await import('@/app/alumna/_acciones/contrasena');

let db: Db;
let sofia: string;
let otra: string;

beforeEach(async () => {
  db = await createTestDb();
  g.__lumaDb = db;
  sofia = await makeStudent(db);
  otra = await makeStudent(db, 'Ana');
  state.alumna = { id: sofia };
  // Su sesión nació hace un minuto (al escribir el código de «Crea tu cuenta»).
  await db.insert(studentSession).values({ id: 'ses-sofia', token: 'tok-sofia', userId: sofia, createdAt: new Date(Date.now() - 60_000), expiresAt: new Date(Date.now() + 86_400_000) });
  state.sesion = 'ses-sofia';
});
afterAll(() => {
  g.__lumaDb = undefined;
});

const conContrasena = (id: string) => db.insert(studentAccount).values({ id: `cred-${id}`, accountId: id, providerId: 'credential', userId: id, password: 'hash' });

describe('yaTieneContrasenaAction (tras el reintento que dice PASE en «Crea tu cuenta»)', () => {
  it('dice si la alumna de la sesión tiene contraseña, y nada más', async () => {
    expect(await yaTieneContrasenaAction()).toBe(false);
    await conContrasena(sofia);
    expect(await yaTieneContrasenaAction()).toBe(true);
  });

  // T17-5: el reintento dice PASE y la cuenta ya tenía contraseña de antes: no cuenta como la que se acaba de guardar.
  it('una contraseña de antes de esta sesión no cuenta', async () => {
    const antes = new Date(Date.now() - 3_600_000);
    await db.insert(studentAccount).values({ id: `cred-${sofia}`, accountId: sofia, providerId: 'credential', userId: sofia, password: 'hash', createdAt: antes, updatedAt: antes });
    expect(await yaTieneContrasenaAction()).toBe(false);
  });

  it('sin el id de la sesión, no', async () => {
    await conContrasena(sofia);
    state.sesion = null;
    expect(await yaTieneContrasenaAction()).toBe(false);
  });

  it('mira solo a la de la sesión: la contraseña de otra no cuenta', async () => {
    await conContrasena(otra);
    expect(await yaTieneContrasenaAction()).toBe(false);
  });

  it('Google no es contraseña', async () => {
    await db.insert(studentAccount).values({ id: `g-${sofia}`, accountId: 'google-123', providerId: 'google', userId: sofia });
    expect(await yaTieneContrasenaAction()).toBe(false);
  });

  it('sin sesión, no', async () => {
    await conContrasena(sofia);
    state.alumna = null;
    expect(await yaTieneContrasenaAction()).toBe(false);
  });

  it('si la base falla, no, y lo anota sin detalle', async () => {
    const espia = vi.spyOn(console, 'error').mockImplementation(() => {});
    g.__lumaDb = { select: () => { throw Object.assign(new Error('falló con sofia@prueba.mx'), { code: '57P01' }); } } as unknown as Db;
    expect(await yaTieneContrasenaAction()).toBe(false);
    expect(espia).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(espia.mock.calls[0])).not.toContain('sofia@prueba.mx');
    espia.mockRestore();
  });
});
