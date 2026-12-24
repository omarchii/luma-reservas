import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { notices } from '@/lib/booking/notices';
import { readState } from '@/lib/system-state';
import { makeStudent } from './helpers/booking';
import { createTestDb } from './helpers/db';

const deliver = vi.hoisted(() => vi.fn(async (): Promise<{ tomados: number; terminados: number }> => ({ tomados: 0, terminados: 0 })));
vi.mock('server-only', () => ({}));
vi.mock('@/lib/avisos/entrega', () => ({ deliverRound: deliver, BATCH: 50 }));

const { KICK_DELAY_MS, deliveryDepsFromEnv, startDeliveryLoop, stopDeliveryLoop } = await import('@/lib/avisos/ciclo');
const { kickDelivery, setDeliveryKick } = await import('@/lib/avisos/empujon');
const { notifyStudent } = await import('@/lib/booking/core');

const deps = { sendEmail: async () => undefined, push: null, origin: 'x', assetsBase: 'y' };

beforeEach(() => {
  deliver.mockClear();
});
afterEach(() => {
  stopDeliveryLoop();
  vi.useRealTimers();
});

describe('el ciclo de envíos', () => {
  it('arranca una sola vez por proceso y da una vuelta al arrancar', async () => {
    vi.useFakeTimers();
    const db = {} as Db;
    expect(startDeliveryLoop(() => db, () => deps)).toBe(true);
    expect(startDeliveryLoop(() => db, () => deps)).toBe(false);
    await vi.advanceTimersByTimeAsync(0);
    expect(deliver).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(deliver).toHaveBeenCalledTimes(2);
  });

  it('anota `avisos.reloj` al terminar bien una vuelta: ni colgada ni con falla', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const db = await createTestDb();
    let soltar: () => void = () => undefined;
    deliver.mockRejectedValueOnce(new Error('x'));
    startDeliveryLoop(() => db, () => deps);
    await vi.waitFor(() => expect(console.error).toHaveBeenCalled());
    expect(await readState(db, 'avisos.reloj')).toBeNull();
    deliver.mockImplementationOnce(() => new Promise((r) => (soltar = () => r({ tomados: 0, terminados: 0 }))));
    kickDelivery();
    await vi.waitFor(() => expect(deliver).toHaveBeenCalledTimes(2), KICK_DELAY_MS + 2_000);
    expect(await readState(db, 'avisos.reloj')).toBeNull();
    soltar();
    await vi.waitFor(async () => expect(Date.now() - Date.parse((await readState<string>(db, 'avisos.reloj')) ?? '')).toBeLessThan(5_000), 5_000);
    vi.restoreAllMocks();
  });

  it('el empujón da una vuelta a los pocos segundos; varios juntos, una sola', async () => {
    vi.useFakeTimers();
    startDeliveryLoop(() => ({}) as Db, () => deps);
    await vi.advanceTimersByTimeAsync(0);
    deliver.mockClear();
    kickDelivery();
    kickDelivery();
    kickDelivery();
    await vi.advanceTimersByTimeAsync(KICK_DELAY_MS);
    expect(deliver).toHaveBeenCalledTimes(1);
  });

  it('nunca dos vueltas a la vez: el empujón y el minuto que caen mientras una corre dan una sola al terminar', async () => {
    vi.useFakeTimers();
    let release: (r: { tomados: number; terminados: number }) => void = () => undefined;
    deliver.mockImplementationOnce(() => new Promise<{ tomados: number; terminados: number }>((r) => (release = r)));
    startDeliveryLoop(() => ({}) as Db, () => deps);
    await vi.advanceTimersByTimeAsync(0);
    expect(deliver).toHaveBeenCalledTimes(1);
    kickDelivery();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(deliver).toHaveBeenCalledTimes(1);
    release({ tomados: 0, terminados: 0 });
    await vi.advanceTimersByTimeAsync(0);
    expect(deliver).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(KICK_DELAY_MS);
    expect(deliver).toHaveBeenCalledTimes(2);
  });

  it('si una vuelta llena su tanda, da otra en seguida', async () => {
    vi.useFakeTimers();
    deliver.mockResolvedValueOnce({ tomados: 50, terminados: 50 }).mockResolvedValueOnce({ tomados: 3, terminados: 3 });
    startDeliveryLoop(() => ({}) as Db, () => deps);
    await vi.advanceTimersByTimeAsync(0);
    expect(deliver).toHaveBeenCalledTimes(2);
  });

  it('la vuelta siguiente se decide con los avisos tomados: si uno de los 50 truena, no esperan un minuto', async () => {
    vi.useFakeTimers();
    deliver.mockResolvedValueOnce({ tomados: 50, terminados: 49 }).mockResolvedValueOnce({ tomados: 1, terminados: 1 });
    startDeliveryLoop(() => ({}) as Db, () => deps);
    await vi.advanceTimersByTimeAsync(0);
    expect(deliver).toHaveBeenCalledTimes(2);
  });

  it('si una vuelta falla, solo se anota', async () => {
    vi.useFakeTimers();
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    deliver.mockRejectedValueOnce(new Error('sin base'));
    expect(startDeliveryLoop(() => ({}) as Db, () => deps)).toBe(true);
    await vi.advanceTimersByTimeAsync(0);
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });

  it('sin ciclo, el empujón no hace nada', () => {
    expect(() => kickDelivery()).not.toThrow();
  });

  it('en el ciclo real, un correo por segundo; sin llaves, sin push', () => {
    const real = deliveryDepsFromEnv({ NODE_ENV: 'development' });
    expect(real.emailGapMs).toBe(1_000);
    expect(real.push).toBeNull();
    expect(real.origin).toBe('http://reservas.localhost:3000');
  });
});

describe('notifyStudent da el empujón', () => {
  it('solo cuando el aviso entra a la bandeja (no si ya estaba)', async () => {
    const db = await createTestDb();
    const sofia = await makeStudent(db);
    const kick = vi.fn();
    setDeliveryKick(kick);
    try {
      await notifyStudent(db, sofia, notices.meta(1, 10));
      await notifyStudent(db, sofia, notices.meta(1, 10));
      expect(kick).toHaveBeenCalledTimes(1);
    } finally {
      setDeliveryKick(undefined);
    }
  });
});
