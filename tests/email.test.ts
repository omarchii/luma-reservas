import { describe, expect, it, vi } from 'vitest';
import { consoleDriver, driverFromEnv, resendDriver } from '@/lib/email/drivers';
import { accountEmail } from '@/lib/email/templates';

describe('accountEmail', () => {
  it('invitación con nombre y enlace', () => {
    const m = accountEmail({ kind: 'invite', name: 'Gaby', url: 'https://x.mx/r/abc' });
    expect(m.subject).toBe('Te damos la bienvenida al sistema de LÜMA');
    expect(m.text).toContain('Hola, Gaby.');
    expect(m.text).toContain('https://x.mx/r/abc');
    expect(m.text).toContain('24 horas');
  });

  it('cambio de contraseña', () => {
    const m = accountEmail({ kind: 'reset', name: 'Gaby', url: 'https://x.mx/r/abc' });
    expect(m.subject).toBe('Cambia tu contraseña de LÜMA');
  });

  it('escapa el nombre en el HTML', () => {
    const m = accountEmail({ kind: 'invite', name: '<b>Gaby</b>', url: 'https://x.mx' });
    expect(m.html).toContain('&lt;b&gt;Gaby&lt;/b&gt;');
    expect(m.html).not.toContain('<b>Gaby</b>');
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

  it('resend avisa si falla', async () => {
    const fetchImpl = vi.fn(async () => new Response('bad', { status: 422 }));
    await expect(resendDriver('k', 'f', fetchImpl).send(msg)).rejects.toThrow('422');
  });

  it('elige driver por variables', () => {
    expect(() => driverFromEnv({ EMAIL_PROVIDER: 'resend' })).toThrow('RESEND_API_KEY');
    expect(driverFromEnv({})).toBeDefined();
  });

  it('en producción exige EMAIL_PROVIDER', () => {
    expect(() => driverFromEnv({ NODE_ENV: 'production' })).toThrow('EMAIL_PROVIDER');
    expect(driverFromEnv({ NODE_ENV: 'production', EMAIL_PROVIDER: 'console' })).toBeDefined();
  });
});
