import { describe, expect, it, vi } from 'vitest';
import { emailAssetsBase } from '@/lib/email/assets';
import { AlreadySentError, RESEND_TIMEOUT_MS, consoleDriver, driverFromEnv, resendDriver } from '@/lib/email/drivers';

describe('emailAssetsBase', () => {
  it('usa BETTER_AUTH_URL sin la diagonal final', () => {
    expect(emailAssetsBase({ BETTER_AUTH_URL: 'https://app.lumapilates.mx/' })).toBe('https://app.lumapilates.mx/correo');
  });
  it('sin la variable usa localhost', () => {
    expect(emailAssetsBase({})).toBe('http://localhost:3000/correo');
  });
});

describe('drivers', () => {
  const msg = { to: 'gaby@correo.mx', subject: 'Hola', text: 'texto', html: '<p>texto</p>' };

  it('consola escribe destinatario y texto', async () => {
    const log = vi.fn();
    await consoleDriver(log).send(msg);
    expect(log.mock.calls.flat().join(' ')).toContain('gaby@correo.mx');
    expect(log.mock.calls.flat().join(' ')).toContain('texto');
  });

  it('resend manda el correo a su API', async () => {
    const fetchImpl = vi.fn(async () => new Response('{}', { status: 200 }));
    await resendDriver('key123', 'LÜMA <no@luma.mx>', fetchImpl).send(msg);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.resend.com/emails');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer key123');
    expect(JSON.parse(init.body as string)).toMatchObject({ from: 'LÜMA <no@luma.mx>', to: ['gaby@correo.mx'], subject: 'Hola' });
  });

  it('resend tiene tiempo límite: si su API no responde, corta y avisa (15 s por omisión)', async () => {
    const colgado = vi.fn(
      async (_url: string, init: RequestInit) => new Promise<Response>((_, reject) => init.signal!.addEventListener('abort', () => reject(init.signal!.reason))),
    );
    await expect(resendDriver('k', 'f', colgado as unknown as typeof fetch, 20).send(msg)).rejects.toMatchObject({ name: 'TimeoutError' });
    expect(RESEND_TIMEOUT_MS).toBe(15_000);
    const fetchImpl = vi.fn(async () => new Response('{}', { status: 200 }));
    await resendDriver('k', 'f', fetchImpl).send(msg);
    expect((fetchImpl.mock.calls[0] as unknown as [string, RequestInit])[1].signal).toBeInstanceOf(AbortSignal);
  });

  it('resend manda la llave para no repetir (Idempotency-Key) solo si quien llama la pasa', async () => {
    const fetchImpl = vi.fn(async () => new Response('{}', { status: 200 }));
    await resendDriver('k', 'f', fetchImpl).send({ ...msg, idempotencyKey: 'aviso-123-correo' });
    await resendDriver('k', 'f', fetchImpl).send(msg);
    const headers = fetchImpl.mock.calls.map((c) => (c as unknown as [string, RequestInit])[1].headers as Record<string, string>);
    expect(headers[0]['Idempotency-Key']).toBe('aviso-123-correo');
    expect(headers[1]).not.toHaveProperty('Idempotency-Key');
    // La llave no va en el cuerpo del correo.
    expect(JSON.parse((fetchImpl.mock.calls[0] as unknown as [string, RequestInit])[1].body as string)).not.toHaveProperty('idempotencyKey');
  });

  it('resend: un 409 invalid_idempotent_request (la misma llave con otro cuerpo) lanza AlreadySentError: ese correo ya salió', async () => {
    const r409 = (name: string) => vi.fn(async () => new Response(JSON.stringify({ statusCode: 409, name, message: 'x' }), { status: 409 }));
    const conLlave = { ...msg, idempotencyKey: 'aviso-1-correo' };
    await expect(resendDriver('k', 'f', r409('invalid_idempotent_request') as unknown as typeof fetch).send(conLlave)).rejects.toBeInstanceOf(AlreadySentError);
    // Otro 409 (la misma llave todavía en curso) o sin llave: un error cualquiera.
    await expect(resendDriver('k', 'f', r409('concurrent_idempotent_requests') as unknown as typeof fetch).send(conLlave)).rejects.not.toBeInstanceOf(AlreadySentError);
    await expect(resendDriver('k', 'f', r409('invalid_idempotent_request') as unknown as typeof fetch).send(msg)).rejects.not.toBeInstanceOf(AlreadySentError);
    const roto = vi.fn(async () => new Response('no es json', { status: 409 }));
    await expect(resendDriver('k', 'f', roto as unknown as typeof fetch).send(conLlave)).rejects.toThrow('409');
  });

  it('resend avisa si falla', async () => {
    const fetchImpl = vi.fn(async () => new Response('bad', { status: 422 }));
    await expect(resendDriver('k', 'f', fetchImpl).send(msg)).rejects.toThrow('422');
  });

  it('elige driver por variables', () => {
    expect(() => driverFromEnv({ EMAIL_PROVIDER: 'resend' })).toThrow('RESEND_API_KEY');
    expect(driverFromEnv({})).toBeDefined();
  });

  it('en producción exige EMAIL_PROVIDER=resend: sin ella, vacía o con `console` lanza', () => {
    expect(() => driverFromEnv({ NODE_ENV: 'production' })).toThrow('Falta EMAIL_PROVIDER en producción');
    expect(() => driverFromEnv({ NODE_ENV: 'production', EMAIL_PROVIDER: '' })).toThrow('Falta EMAIL_PROVIDER en producción');
    expect(() => driverFromEnv({ NODE_ENV: 'production', EMAIL_PROVIDER: 'console' })).toThrow('EMAIL_PROVIDER=console no se permite en producción');
    expect(driverFromEnv({ NODE_ENV: 'production', EMAIL_PROVIDER: 'resend', RESEND_API_KEY: 're_x', EMAIL_FROM: 'a@b.mx' })).toBeDefined();
  });

  it('un valor desconocido no cae en la consola: avisa, en cualquier ambiente', () => {
    for (const env of [{}, { NODE_ENV: 'production' }]) {
      expect(() => driverFromEnv({ ...env, EMAIL_PROVIDER: 'Resend' })).toThrow('EMAIL_PROVIDER no válido: "Resend". Usa "resend" o "console".');
      expect(() => driverFromEnv({ ...env, EMAIL_PROVIDER: 'resend ' })).toThrow('EMAIL_PROVIDER no válido');
    }
    // Vacía cuenta como sin poner: en desarrollo, la consola.
    expect(driverFromEnv({ EMAIL_PROVIDER: '' })).toBeDefined();
  });
});
