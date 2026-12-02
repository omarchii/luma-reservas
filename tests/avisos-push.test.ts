import { beforeEach, describe, expect, it, vi } from 'vitest';

const send = vi.hoisted(() => vi.fn());
vi.mock('server-only', () => ({}));
vi.mock('web-push', () => ({ default: { sendNotification: send } }));

const { vapidFromEnv } = await import('@/lib/avisos/vapid');
const { webPushSender } = await import('@/lib/avisos/push');

// Un par de prueba (no es el de producción).
const PUB = 'BGvRM2KegF8XxWIOnEBjOSTSjzTTsOtCpLqXVQz6OW0a4jukRrW_YQmC2c2EouRwOYckXiHcPKP1X2bW6pDNouY';
const PRIV = 'eYj1BXCN34KZ5hCuPl9iaE0wZSAKVoruXuyhnaoXxh0';
const ENV = { ALUMNA_HOST: 'reservas.lumapilates.mx', VAPID_PUBLIC_KEY: PUB, VAPID_PRIVATE_KEY: PRIV };

describe('las llaves VAPID (lectura 9)', () => {
  it('sin ninguna, no hay avisos de la app', () => {
    expect(vapidFromEnv({ ALUMNA_HOST: 'reservas.lumapilates.mx' })).toBeNull();
  });

  it('con las dos, el asunto es la dirección de la app', () => {
    expect(vapidFromEnv(ENV)).toEqual({ publicKey: PUB, privateKey: PRIV, subject: 'https://reservas.lumapilates.mx' });
  });

  it('en local la dirección es http, que web-push rechaza: el asunto es el buzón del estudio', () => {
    expect(vapidFromEnv({ ...ENV, ALUMNA_HOST: 'reservas.localhost:3000' })?.subject).toBe('mailto:hola@lumapilates.mx');
  });

  it('las dos o ninguna, y con su formato', () => {
    expect(() => vapidFromEnv({ ...ENV, VAPID_PRIVATE_KEY: '' })).toThrow('pon las dos o ninguna');
    expect(() => vapidFromEnv({ ...ENV, VAPID_PUBLIC_KEY: 'abc' })).toThrow('pnpm avisos:llaves');
    expect(() => vapidFromEnv({ ...ENV, VAPID_PRIVATE_KEY: PUB })).toThrow('pnpm avisos:llaves');
  });
});

describe('mandar un push', () => {
  const vapid = { publicKey: PUB, privateKey: PRIV, subject: 'https://reservas.lumapilates.mx' };
  const to = { endpoint: 'https://fcm.googleapis.com/fcm/send/abc', p256dh: 'p', auth: 'a' };
  const msg = { payload: '{"title":"Hola"}', ttl: 600, urgency: 'high' as const, topic: 'abc' };

  // Con llaves: si devuelve el mock, Vitest lo toma como limpieza y lo llama al terminar cada prueba.
  beforeEach(() => {
    send.mockReset();
  });

  it('le pasa a web-push la suscripción, el mensaje y las llaves', async () => {
    send.mockResolvedValue({ statusCode: 201 });
    expect(await webPushSender(vapid)(to, msg)).toBe('ok');
    expect(send).toHaveBeenCalledWith({ endpoint: to.endpoint, keys: { p256dh: 'p', auth: 'a' } }, msg.payload, {
      TTL: 600,
      urgency: 'high',
      topic: 'abc',
      timeout: 10_000,
      vapidDetails: vapid,
    });
  });

  it.each([404, 410])('%i: el aparato ya no existe, sin reintento', async (statusCode) => {
    send.mockRejectedValue(Object.assign(new Error('x'), { statusCode }));
    expect(await webPushSender(vapid, { retryDelayMs: 0 })(to, msg)).toBe('gone');
    expect(send).toHaveBeenCalledTimes(1);
  });

  it.each([429, 500, 503])('%i: lo intenta una vez más y, si pasa, salió (lectura 17)', async (statusCode) => {
    send.mockRejectedValueOnce(Object.assign(new Error('x'), { statusCode })).mockResolvedValueOnce({ statusCode: 201 });
    expect(await webPushSender(vapid, { retryDelayMs: 0 })(to, msg)).toBe('ok');
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('si falla otra vez: falló, y al registro solo va el estado', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    send.mockRejectedValue(Object.assign(new Error('https://fcm.googleapis.com/fcm/send/abc dijo que no'), { statusCode: 429 }));
    expect(await webPushSender(vapid, { retryDelayMs: 0 })(to, msg)).toBe('error');
    expect(send).toHaveBeenCalledTimes(2);
    expect(log.mock.calls.flat().join(' ')).not.toContain('fcm.googleapis.com');
    log.mockRestore();
  });

  it.each([400, 403, 413])('%i: falló, sin reintento', async (statusCode) => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    send.mockRejectedValue(Object.assign(new Error('x'), { statusCode }));
    expect(await webPushSender(vapid, { retryDelayMs: 0 })(to, msg)).toBe('error');
    expect(send).toHaveBeenCalledTimes(1);
    log.mockRestore();
  });
});
