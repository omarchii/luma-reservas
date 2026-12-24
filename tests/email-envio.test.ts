import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { createTestDb } from './helpers/db';

const base = vi.hoisted(() => ({ db: null as unknown }));
vi.mock('@/db', async (original) => ({
  ...(await original<typeof import('@/db')>()),
  get db() {
    return base.db;
  },
}));

const { sendEmail } = await import('@/lib/email');
const { correosDeHoy, salidaDeCorreo } = await import('@/lib/email/cupo');

const msg = { to: 'sofia@prueba.mx', subject: 'Hola', text: 't', html: '<p>t</p>' };
const HOY = new Date('2026-11-23T20:00:00Z');
let db: Db;

beforeEach(async () => {
  db = await createTestDb();
  base.db = db;
  vi.useFakeTimers({ now: HOY, toFake: ['Date'] });
  vi.stubEnv('EMAIL_PROVIDER', 'resend');
  vi.stubEnv('RESEND_API_KEY', 'k');
  vi.stubEnv('EMAIL_FROM', 'LÜMA <no@prueba.mx>');
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
const resend = (status: number, body: object, headers: Record<string, string> = {}) =>
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status, headers })));

describe('sendEmail guarda lo que contesta Resend', () => {
  it('cuántos van hoy', async () => {
    resend(200, { id: 'x' }, { 'x-resend-daily-quota': '31' });
    await sendEmail(msg);
    await vi.waitFor(async () => expect(await correosDeHoy(db, HOY)).toBe(31));
  });

  it('que se acabó el cupo', async () => {
    resend(429, { name: 'daily_quota_exceeded', message: 'x' });
    await expect(sendEmail(msg)).rejects.toThrow('429');
    await vi.waitFor(async () => expect(await salidaDeCorreo(db, HOY)).toMatchObject({ sale: false, motivo: 'cupo' }));
  });

  it('si no se puede guardar, el correo salió igual y el registro no trae a quién iba', async () => {
    base.db = { insert: () => { throw new Error(`falló para ${msg.to}`); } };
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    resend(200, { id: 'x' }, { 'x-resend-daily-quota': '31' });
    await expect(sendEmail(msg)).resolves.toBeUndefined();
    await vi.waitFor(() => expect(err).toHaveBeenCalled());
    expect(JSON.stringify(err.mock.calls)).not.toContain(msg.to);
  });
});
