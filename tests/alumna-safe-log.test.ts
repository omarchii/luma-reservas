import { APIError } from 'better-auth/api';
import { describe, expect, it } from 'vitest';
import { errorSummary } from '@/lib/alumna/safe-log';

describe('lo que va al registro de un error de la alumna', () => {
  it('de un error de la base, el tipo y el código de Postgres; nunca el mensaje', () => {
    const err = Object.assign(new Error('insert into student values ($1) -- sofia@prueba.mx'), { name: 'DrizzleQueryError', cause: { code: '23505' } });
    expect(errorSummary(err)).toBe('DrizzleQueryError 23505');
  });

  it('de Better Auth, también su estado y su código, sin el mensaje', () => {
    const err = new APIError('UNAUTHORIZED', { code: 'FAILED_TO_GET_SESSION', message: 'Failed to get session' });
    expect(errorSummary(err)).toBe('APIError UNAUTHORIZED FAILED_TO_GET_SESSION');
  });

  it('de lo que responde Google al rechazar el código, solo el error, su descripción y el estado', () => {
    // Así llega la respuesta de Google cuando no acepta el código (un objeto, no un Error).
    const google = { error: 'invalid_grant', error_description: 'Malformed auth code.', status: 400, statusText: 'Bad Request', id_token: 'token-secreto', email: 'sofia@prueba.mx' };
    const out = errorSummary(google);
    expect(out).toBe('object 400 invalid_grant "Malformed auth code."');
    for (const v of ['token-secreto', 'sofia@prueba.mx', 'Bad Request']) expect(out).not.toContain(v);
  });

  it('lo que no es texto, o no tiene la forma de un código, no pasa', () => {
    expect(errorSummary({ error: { email: 'sofia@prueba.mx' }, error_description: 42, status: 'sofía' })).toBe('object');
    expect(errorSummary({ error: 'sofia@prueba.mx', error_description: 'No hay cuenta para sofia@prueba.mx' })).toBe('object');
    expect(errorSummary({ error_description: `línea\ncon salto y "comillas"` })).toBe('object');
    expect(errorSummary({ error_description: 'x'.repeat(201) })).toBe('object');
    // La descripción va solo junto a un error de OAuth válido (RFC 6749, 5.2): sola podría ser cualquier texto.
    expect(errorSummary({ error_description: 'Sofia Martinez 998 214 5530' })).toBe('object');
    expect(errorSummary({ error: 'sofia.m', error_description: 'Sofia Martinez 998 214 5530' })).toBe('object');
    const odd = new APIError('BAD_REQUEST', { code: 'sofia@prueba.mx', message: 'x' });
    expect(errorSummary(odd)).toBe('APIError BAD_REQUEST');
  });

  it('el error de OAuth pasa solo en minúsculas, como los códigos de la RFC 6749 («invalid_grant»)', () => {
    // Con mayúsculas o números podría ser un nombre («Sofia») o un celular, y con él pasaría también la descripción.
    expect(errorSummary({ error: 'Sofia', error_description: 'Malformed auth code.' })).toBe('object');
    expect(errorSummary({ error: 'INVALID_GRANT' })).toBe('object');
    expect(errorSummary({ error: '9982145530' })).toBe('object');
    expect(errorSummary({ body: { error: 'access_denied' } })).toBe('object access_denied');
  });
});
