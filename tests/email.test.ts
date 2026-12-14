import { describe, expect, it, vi } from 'vitest';
import { emailAssetsBase } from '@/lib/email/assets';
import { AlreadySentError, RESEND_TIMEOUT_MS, consoleDriver, driverFromEnv, resendDriver } from '@/lib/email/drivers';
import type { EmailFooter } from '@/lib/email/footer';
import { accountEmail, requestEmail, tokenEmail } from '@/lib/email/templates';

const footer: EmailFooter = { whatsapp: { texto: '+52 998 407 8307', url: 'https://wa.me/529984078307' }, direccion: 'Av. Las Torres' };
const assetsBase = 'https://app.lumapilates.mx/correo';

describe('accountEmail', () => {
  it('invitación con nombre, enlace, pie y versión en texto', () => {
    const m = accountEmail({ kind: 'invite', name: 'Gaby', url: 'https://x.mx/r/abc', footer, assetsBase });
    expect(m.subject).toBe('Ya eres parte del equipo de LÜMA');
    expect(m.text).toContain('Hola, Gaby');
    expect(m.text).toContain('https://x.mx/r/abc');
    expect(m.text).toContain('24 horas');
    expect(m.text).toContain('Entras cuando quieras en x.mx');
    expect(m.html).toContain('href="https://x.mx/r/abc"');
    expect(m.html).toContain('Av. Las Torres');
    expect(m.html).toContain(`${assetsBase}/logo-carbon.png`);
  });

  it('cambio de contraseña', () => {
    const m = accountEmail({ kind: 'reset', name: 'Gaby', url: 'https://x.mx/r/abc', footer, assetsBase });
    expect(m.subject).toBe('Cambia tu contraseña de LÜMA');
    expect(m.text).toContain('Si no lo pediste');
  });

  it('escapa el nombre en el HTML', () => {
    const m = accountEmail({ kind: 'invite', name: '<b>Gaby</b>', url: 'https://x.mx', footer, assetsBase });
    expect(m.html).toContain('&lt;b&gt;Gaby&lt;/b&gt;');
    expect(m.html).not.toContain('<b>Gaby</b>');
  });
});

describe('tokenEmail', () => {
  it('habla del permiso de GitHub y da los 3 pasos', () => {
    const m = tokenEmail({ daysLeft: 30, repo: 'omarchii/luma-web', footer, assetsBase });
    expect(m.subject).toBe('El botón Publicar de LÜMA deja de funcionar pronto');
    expect(m.text).toContain('30 días');
    expect(m.text).toContain('GitHub');
    expect(m.text).toContain('GITHUB_TOKEN_PUBLICAR');
    expect(m.text).toContain('Paso 3');
    expect(m.html).not.toContain('El equipo de LÜMA');
  });
  it('vencido', () => {
    expect(tokenEmail({ daysLeft: -2, repo: '', footer, assetsBase }).subject).toBe('El botón Publicar de LÜMA dejó de funcionar');
  });
});

describe('requestEmail', () => {
  it('dice quién propone y qué, con el botón a la solicitud y por qué le llega', () => {
    const url = 'https://app.lumapilates.mx/panel/equipo/solicitudes/abc';
    const m = requestEmail({ name: 'Ximena', coach: 'Gaby', changes: ['la presentación', 'la foto'], url, footer, assetsBase });
    expect(m.subject).toBe('Gaby propone un cambio a su perfil');
    expect(m.text).toContain('Hola, Ximena: Gaby quiere cambiar la presentación y la foto de su perfil');
    expect(m.text).toContain('Revisar la propuesta');
    expect(m.text).toContain(url);
    expect(m.html).toContain(`href="${url}"`);
    expect(m.text).toContain('Cuando una coach propone un cambio');
    expect(m.text).toContain('Lo apagas en Cuenta');
  });

  it('escapa el nombre de la coach en el HTML', () => {
    const m = requestEmail({ name: 'Ximena', coach: '<b>Gaby</b>', changes: ['la foto'], url: 'https://x.mx', footer, assetsBase });
    expect(m.html).not.toContain('<b>Gaby</b>');
  });
});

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
