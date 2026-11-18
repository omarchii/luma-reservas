import { describe, expect, it } from 'vitest';
import { checkEnv } from '@/lib/env-check';

const prod = {
  NODE_ENV: 'production',
  DATABASE_URL: 'postgres://u:p@localhost:5432/luma',
  BETTER_AUTH_SECRET: 'secreto',
  BETTER_AUTH_URL: 'https://sistema.lumapilates.mx',
  EMAIL_PROVIDER: 'console',
  PUBLISH_PROVIDER: 'github',
  GITHUB_TOKEN_PUBLICAR: 'tok',
  GITHUB_REPO: 'dueno/luma-web',
  CORREO_DESARROLLADOR: 'x@y.mx',
  PHOTO_STORAGE: 'r2',
  R2_ACCOUNT_ID: 'a',
  R2_ACCESS_KEY_ID: 'b',
  R2_SECRET_ACCESS_KEY: 'c',
  R2_BUCKET: 'd',
  R2_PUBLIC_URL: 'https://fotos.lumapilates.mx',
};

describe('checkEnv (al arrancar)', () => {
  it('con todo puesto, arranca', () => {
    expect(() => checkEnv(prod)).not.toThrow();
  });

  it('en desarrollo no exige nada', () => {
    expect(() => checkEnv({ NODE_ENV: 'development' })).not.toThrow();
  });

  it.each([
    ['DATABASE_URL', 'Falta DATABASE_URL'],
    ['PHOTO_STORAGE', 'Falta PHOTO_STORAGE'],
    ['EMAIL_PROVIDER', 'Falta EMAIL_PROVIDER'],
    ['PUBLISH_PROVIDER', 'Falta PUBLISH_PROVIDER'],
    ['BETTER_AUTH_SECRET', 'Falta BETTER_AUTH_SECRET'],
    ['BETTER_AUTH_URL', 'Falta BETTER_AUTH_URL'],
    ['R2_BUCKET', 'Faltan variables de R2'],
  ])('en producción, sin %s no arranca', (key, message) => {
    expect(() => checkEnv({ ...prod, [key]: undefined })).toThrow(message);
  });

  it('en producción no arranca con fotos en disco salvo que se pida a propósito', () => {
    expect(() => checkEnv({ ...prod, PHOTO_STORAGE: 'local' })).toThrow('PHOTO_STORAGE=local no se permite');
    expect(() => checkEnv({ ...prod, PHOTO_STORAGE: 'local', PHOTO_ALLOW_LOCAL_IN_PRODUCTION: '1' })).not.toThrow();
  });

  it('en producción no arranca con el simulador de publicar', () => {
    expect(() => checkEnv({ ...prod, PUBLISH_PROVIDER: 'simulado' })).toThrow('PUBLISH_PROVIDER=simulado no se permite en producción');
  });

  it('en producción pide el correo para avisos técnicos', () => {
    const { CORREO_DESARROLLADOR: _, ...sin } = prod;
    expect(() => checkEnv(sin)).toThrow('Falta CORREO_DESARROLLADOR');
  });

  it('en local el simulador sigue permitido', () => {
    expect(() => checkEnv({ NODE_ENV: 'development', PUBLISH_PROVIDER: 'simulado' })).not.toThrow();
  });
});
