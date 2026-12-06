import { randomUUID } from 'node:crypto';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { pushSubscription, studentNotification, studentSession } from '@/db/schema';
import { makeStudent } from './helpers/booking';
import { createTestDb } from './helpers/db';

const state = vi.hoisted(() => ({ alumna: null as null | { id: string; profileComplete: boolean }, sessionId: null as string | null, dbFault: null as Error | null }));
vi.mock('server-only', () => ({}));
vi.mock('next/headers', () => ({ headers: async () => new Headers({ 'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X)' }) }));
vi.mock('@/lib/alumna/session', () => ({ getAlumna: async () => state.alumna, alumnaSessionId: async () => state.sessionId }));
// Una falla de la base que no es la llave foránea: su error trae la dirección del aparato, como los de Drizzle.
vi.mock('@/lib/avisos/aparatos', async (original) => {
  const real = await original<typeof import('@/lib/avisos/aparatos')>();
  const fault = () => {
    if (state.dbFault) throw state.dbFault;
  };
  return {
    ...real,
    savePushDevice: async (...args: Parameters<typeof real.savePushDevice>) => (fault(), real.savePushDevice(...args)),
    removePushDevice: async (...args: Parameters<typeof real.removePushDevice>) => (fault(), real.removePushDevice(...args)),
  };
});

const g = globalThis as unknown as { __lumaDb?: Db };
const acciones = await import('@/app/alumna/_acciones/avisos');

let db: Db;
let sofia: string;
const SUB = { endpoint: 'https://web.push.apple.com/abc', keys: { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) } };

beforeEach(async () => {
  db = await createTestDb();
  g.__lumaDb = db;
  sofia = await makeStudent(db);
  const sid = randomUUID();
  await db.insert(studentSession).values({ id: sid, token: randomUUID(), userId: sofia, expiresAt: new Date(Date.now() + 86_400_000) });
  state.alumna = { id: sofia, profileComplete: true };
  state.sessionId = sid;
  state.dbFault = null;
});
afterAll(() => {
  g.__lumaDb = undefined;
  delete process.env.VAPID_PUBLIC_KEY;
  delete process.env.VAPID_PRIVATE_KEY;
});

describe('el aparato', () => {
  it('se guarda con la sesión de la petición, nunca con lo que mande el navegador', async () => {
    expect(await acciones.saveDeviceAction({ ...SUB, studentId: 'otra' })).toEqual({ ok: true, data: undefined });
    const [d] = await db.select().from(pushSubscription);
    expect(d).toMatchObject({ studentId: sofia, sessionId: state.sessionId, device: 'iPhone' });
  });

  it('sin sesión, se lo dice', async () => {
    state.sessionId = null;
    expect(await acciones.saveDeviceAction(SUB)).toEqual({ ok: false, message: 'Tu sesión se cerró. Entra de nuevo.' });
    state.alumna = null;
    expect(await acciones.saveDeviceAction(SUB)).toEqual({ ok: false, message: 'Tu sesión se cerró. Entra de nuevo.' });
  });

  it('si la sesión se cerró en otra pestaña mientras guardaba, se lo dice; al registro no va el aparato', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    // Una sesión que ya no está en la base: la llave foránea de push_subscription la rechaza.
    state.sessionId = randomUUID();
    expect(await acciones.saveDeviceAction(SUB)).toEqual({ ok: false, message: 'Tu sesión se cerró. Entra de nuevo.' });
    expect(log.mock.calls.flat().join(' ')).not.toContain(SUB.endpoint);
    log.mockRestore();
  });

  it('si la base falla al guardarlo o al quitarlo, al registro no va la dirección del aparato', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    state.dbFault = Object.assign(new Error(`Failed query: insert into push_subscription params: ${SUB.endpoint},${SUB.keys.p256dh}`), { code: '08006' });
    expect(await acciones.saveDeviceAction(SUB)).toMatchObject({ ok: false });
    state.dbFault = Object.assign(new Error(`Failed query: delete from push_subscription params: ${SUB.endpoint}`), { code: '08006' });
    expect(await acciones.removeDeviceAction(SUB.endpoint)).toMatchObject({ ok: false });
    expect(log).toHaveBeenCalledTimes(2);
    const logged = log.mock.calls.flat().map((a) => (a instanceof Error ? `${a.message} ${a.stack}` : String(a))).join(' ');
    expect(logged).not.toContain(SUB.endpoint);
    expect(logged).not.toContain(SUB.keys.p256dh);
    log.mockRestore();
  });

  it('una dirección que no es de push: el mensaje amable', async () => {
    expect(await acciones.saveDeviceAction({ ...SUB, endpoint: 'https://malo.mx' })).toEqual({ ok: false, message: 'No pudimos activar los avisos en este aparato.' });
  });

  it('quitarlo', async () => {
    await acciones.saveDeviceAction(SUB);
    expect(await acciones.removeDeviceAction(SUB.endpoint)).toEqual({ ok: true, data: undefined });
    expect(await db.select().from(pushSubscription)).toHaveLength(0);
    expect(await acciones.removeDeviceAction(42)).toEqual({ ok: true, data: undefined });
  });
});

describe('los interruptores y la bandeja', () => {
  it('guardar un interruptor devuelve cómo quedaron todos', async () => {
    expect(await acciones.savePrefsAction({ email: false })).toEqual({ ok: true, data: { email: false, app: true, recordatorio: true, lugar: true, paquete: true } });
  });

  it('lo que manda el navegador no elige a la alumna', async () => {
    const otra = await makeStudent(db, 'Otra');
    expect(await acciones.savePrefsAction({ studentId: otra, email: false })).toMatchObject({ ok: false });
    const [n] = await db.insert(studentNotification).values({ studentId: otra, kind: 'meta', title: 'Suyo', href: '/', dedupeKey: 'meta:1' }).returning();
    expect(await acciones.markNoticeReadAction(n.id)).toEqual({ ok: true, data: undefined });
    const [after] = await db.select().from(studentNotification);
    expect(after.readAt).toBeNull();
  });

  it('marcar como leído, uno y todos', async () => {
    const [a] = await db.insert(studentNotification).values({ studentId: sofia, kind: 'meta', title: 'Uno', href: '/', dedupeKey: 'meta:1' }).returning();
    await db.insert(studentNotification).values({ studentId: sofia, kind: 'meta', title: 'Dos', href: '/', dedupeKey: 'meta:10' });
    expect(await acciones.markNoticeReadAction(a.id)).toEqual({ ok: true, data: undefined });
    expect(await acciones.markAllNoticesReadAction()).toEqual({ ok: true, data: 1 });
  });

  it('abrir la bandeja la trae con sus nuevos y, si la está viendo, los deja vistos', async () => {
    await db.insert(studentNotification).values({ studentId: sofia, kind: 'meta', title: 'Uno', href: '/', dedupeKey: 'meta:1' });
    await db.insert(studentNotification).values({ studentId: sofia, kind: 'meta', title: 'Dos', href: '/', dedupeKey: 'meta:10' });
    expect(await acciones.avisosNuevosAction()).toEqual({ ok: true, data: 2 });
    const r = await acciones.abrirAvisosAction({ marcar: true });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.data.nuevos).toBe(2);
    expect(r.data.items.map((i) => i.read)).toEqual([false, false]);
    expect(await acciones.avisosNuevosAction()).toEqual({ ok: true, data: 0 });
  });

  it('sin «marcar: true» (o con algo que no es booleano) solo la trae', async () => {
    await db.insert(studentNotification).values({ studentId: sofia, kind: 'meta', title: 'Uno', href: '/', dedupeKey: 'meta:1' });
    expect(await acciones.abrirAvisosAction({ marcar: 'sí' })).toMatchObject({ ok: true, data: { nuevos: 1 } });
    expect(await acciones.abrirAvisosAction(null)).toMatchObject({ ok: true, data: { nuevos: 1 } });
    expect(await acciones.avisosNuevosAction()).toEqual({ ok: true, data: 1 });
  });

  it('sin sesión, el error de sesión', async () => {
    state.alumna = null;
    expect(await acciones.abrirAvisosAction({ marcar: true })).toEqual({ ok: false, message: 'Tu sesión se cerró. Entra de nuevo.' });
    expect(await acciones.avisosNuevosAction()).toEqual({ ok: false, message: 'Tu sesión se cerró. Entra de nuevo.' });
  });
});

describe('la llave pública', () => {
  it('null sin llaves; la pública si están', async () => {
    expect(await acciones.pushKeyAction()).toBeNull();
    process.env.VAPID_PUBLIC_KEY = 'BGvRM2KegF8XxWIOnEBjOSTSjzTTsOtCpLqXVQz6OW0a4jukRrW_YQmC2c2EouRwOYckXiHcPKP1X2bW6pDNouY';
    process.env.VAPID_PRIVATE_KEY = 'eYj1BXCN34KZ5hCuPl9iaE0wZSAKVoruXuyhnaoXxh0';
    expect(await acciones.pushKeyAction()).toBe(process.env.VAPID_PUBLIC_KEY);
  });
});
