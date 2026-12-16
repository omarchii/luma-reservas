import { APIError } from 'better-auth/api';
import { describe, expect, it } from 'vitest';
import { errorSummary, mensajeSeguro } from '@/lib/alumna/safe-log';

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
    expect(errorSummary({ error_description: 'Sofia Martinez 998 111 5530' })).toBe('object');
    expect(errorSummary({ error: 'sofia.m', error_description: 'Sofia Martinez 998 111 5530' })).toBe('object');
    const odd = new APIError('BAD_REQUEST', { code: 'sofia@prueba.mx', message: 'x' });
    expect(errorSummary(odd)).toBe('APIError BAD_REQUEST');
  });

  it('el error de OAuth pasa solo en minúsculas, como los códigos de la RFC 6749 («invalid_grant»)', () => {
    // Con mayúsculas o números podría ser un nombre («Sofia») o un celular, y con él pasaría también la descripción.
    expect(errorSummary({ error: 'Sofia', error_description: 'Malformed auth code.' })).toBe('object');
    expect(errorSummary({ error: 'INVALID_GRANT' })).toBe('object');
    expect(errorSummary({ error: '9981115530' })).toBe('object');
    expect(errorSummary({ body: { error: 'access_denied' } })).toBe('object access_denied');
  });
});

describe('mensajeSeguro: el texto de un aviso de Better Auth', () => {
  it('un aviso sin datos pasa tal cual', () => {
    expect(mensajeSeguro('Invalid password')).toBe('Invalid password');
    expect(mensajeSeguro('User not found')).toBe('User not found');
  });

  it('el mensaje de una consulta fallida no pasa', () => {
    expect(mensajeSeguro('Failed query: select "id" from "student" where "email" = $1\nparams: sofia@prueba.mx')).toBe('error de la base (sin el detalle)');
  });

  it('sin correos', () => {
    expect(mensajeSeguro('No se pudo con contable-3@casos.mx hoy')).toBe('No se pudo con [correo] hoy');
  });

  it('sin los valores entre comillas ni los de una llave de los mensajes de Postgres', () => {
    expect(mensajeSeguro('invalid input syntax for type uuid: "a1b2-sofia"')).toBe('invalid input syntax for type uuid: "…"');
    expect(mensajeSeguro('duplicate key value violates unique constraint "student_email_unique"')).toBe('duplicate key value violates unique constraint "…"');
    expect(mensajeSeguro('Key (email)=(sofia.martinez) already exists.')).toBe('Key (email)=(…) already exists.');
    expect(mensajeSeguro('value too long for type character varying(254): «Sofía Martínez»')).toBe('value too long for type character varying(254): «…»');
  });

  it('sin códigos de 6 números', () => {
    expect(mensajeSeguro('OTP 482913 expired')).toBe('OTP [código] expired');
    expect(mensajeSeguro('intento 4829131 y 12345')).toBe('intento 4829131 y 12345');
  });
});
