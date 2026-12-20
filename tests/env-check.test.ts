import { describe, expect, it } from 'vitest';
import { checkEnv } from '@/lib/env-check';
import { entornoConekta, llavesAvisoDePrueba } from './helpers/conekta-falso';

const prod = {
  NODE_ENV: 'production',
  DATABASE_URL: 'postgres://u:p@localhost:5432/luma',
  BETTER_AUTH_SECRET: 'secreto',
  BETTER_AUTH_URL: 'https://sistema.lumapilates.mx',
  ALUMNA_HOST: 'reservas.lumapilates.mx',
  EMAIL_PROVIDER: 'resend',
  RESEND_API_KEY: 're_prueba',
  EMAIL_FROM: 'LÜMA Pilates <hola@lumapilates.mx>',
  PUBLISH_PROVIDER: 'github',
  GITHUB_TOKEN_PUBLICAR: 'tok',
  GITHUB_REPO: 'dueno/luma-web',
  PHOTO_STORAGE: 'r2',
  R2_ACCOUNT_ID: '0123456789abcdef0123456789abcdef',
  R2_ACCESS_KEY_ID: 'b',
  R2_SECRET_ACCESS_KEY: 'c',
  R2_BUCKET: 'd',
  R2_PUBLIC_URL: 'https://fotos.lumapilates.mx',
  VAPID_PUBLIC_KEY: 'BGvRM2KegF8XxWIOnEBjOSTSjzTTsOtCpLqXVQz6OW0a4jukRrW_YQmC2c2EouRwOYckXiHcPKP1X2bW6pDNouY',
  VAPID_PRIVATE_KEY: 'eYj1BXCN34KZ5hCuPl9iaE0wZSAKVoruXuyhnaoXxh0',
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
    ['ALUMNA_HOST', 'Falta ALUMNA_HOST'],
    ['R2_BUCKET', 'Faltan variables de R2'],
  ])('en producción, sin %s no arranca', (key, message) => {
    expect(() => checkEnv({ ...prod, [key]: undefined })).toThrow(message);
  });

  it('en producción no arranca con fotos en disco salvo que se pida a propósito', () => {
    expect(() => checkEnv({ ...prod, PHOTO_STORAGE: 'local' })).toThrow('PHOTO_STORAGE=local no se permite');
    expect(() => checkEnv({ ...prod, PHOTO_STORAGE: 'local', PHOTO_ALLOW_LOCAL_IN_PRODUCTION: '1' })).not.toThrow();
  });

  it('un proveedor de correo mal escrito no arranca (en producción ni en desarrollo)', () => {
    expect(() => checkEnv({ ...prod, EMAIL_PROVIDER: 'Resend' })).toThrow('EMAIL_PROVIDER no válido: "Resend"');
    expect(() => checkEnv({ NODE_ENV: 'development', EMAIL_PROVIDER: 'consola' })).toThrow('EMAIL_PROVIDER no válido: "consola"');
  });

  // F6 de la revisión de la 5a (2026-12-14): con `console` en producción no salía ningún correo y los códigos para entrar
  // y los avisos se escribían en el registro de Railway. En producción solo vale `resend`.
  it('en producción el correo solo puede ir por Resend: `console` o vacío no arrancan', () => {
    expect(() => checkEnv({ ...prod, EMAIL_PROVIDER: 'console' })).toThrow('EMAIL_PROVIDER=console no se permite en producción');
    expect(() => checkEnv({ ...prod, EMAIL_PROVIDER: '' })).toThrow('Falta EMAIL_PROVIDER en producción');
    expect(() => checkEnv({ ...prod, RESEND_API_KEY: undefined })).toThrow('Faltan RESEND_API_KEY o EMAIL_FROM');
    expect(() => checkEnv({ ...prod, EMAIL_FROM: '' })).toThrow('Faltan RESEND_API_KEY o EMAIL_FROM');
  });

  it('fuera de producción la consola sigue valiendo (pnpm dev y las pruebas de navegador)', () => {
    expect(() => checkEnv({ NODE_ENV: 'development', EMAIL_PROVIDER: 'console' })).not.toThrow();
    expect(() => checkEnv({ NODE_ENV: 'test', EMAIL_PROVIDER: 'console' })).not.toThrow();
  });

  it('en producción no arranca con el simulador de publicar', () => {
    expect(() => checkEnv({ ...prod, PUBLISH_PROVIDER: 'simulado' })).toThrow('PUBLISH_PROVIDER=simulado no se permite en producción');
  });

  it('en producción con R2, R2_ACCOUNT_ID debe ser el Account ID de Cloudflare y no el Token value', () => {
    const tokenValue = 'Zx9_Qw3-Lm7p'.repeat(4) + 'Rt2Vb'; // 53 caracteres, con letras fuera de a-f
    expect(tokenValue).toHaveLength(53);
    expect(() => checkEnv({ ...prod, R2_ACCOUNT_ID: tokenValue })).toThrow(
      'R2_ACCOUNT_ID debe ser el Account ID de Cloudflare (32 caracteres, letras a-f y números). No pegues ahí el "Token value".',
    );
    expect(() => checkEnv({ ...prod, R2_ACCOUNT_ID: 'ABCDEF0123456789abcdef0123456789' })).toThrow('R2_ACCOUNT_ID debe ser');
    expect(() => checkEnv({ ...prod, R2_ACCOUNT_ID: 'abcdef0123456789abcdef0123456789' })).not.toThrow();
  });

  it('en producción, la dirección de la alumna no puede ser la del panel', () => {
    expect(() => checkEnv({ ...prod, ALUMNA_HOST: 'sistema.lumapilates.mx' })).toThrow('ALUMNA_HOST no puede ser la misma dirección que BETTER_AUTH_URL');
  });

  it('en producción no arranca con el código fijo de las pruebas', () => {
    expect(() => checkEnv({ ...prod, ALUMNA_CODIGO_FIJO: '482917' })).toThrow('ALUMNA_CODIGO_FIJO es solo para pruebas');
    expect(() => checkEnv({ ...prod, ALUMNA_FILTRADAS_LOCAL: '1' })).toThrow('ALUMNA_FILTRADAS_LOCAL es solo para pruebas');
    expect(() => checkEnv({ ...prod, E2E: '1' })).toThrow('E2E es solo para pruebas');
    expect(() => checkEnv({ ...prod, NEXT_PUBLIC_E2E: '1' })).toThrow('NEXT_PUBLIC_E2E es solo para pruebas');
  });

  it('Google lleva sus dos variables o ninguna', () => {
    expect(() => checkEnv({ ...prod, GOOGLE_CLIENT_ID: 'id' })).toThrow('Google necesita GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET');
    expect(() => checkEnv({ ...prod, GOOGLE_CLIENT_ID: 'id', GOOGLE_CLIENT_SECRET: 'secreto' })).not.toThrow();
  });

  it('fuera de producción, Google con una sola variable tampoco arranca', () => {
    expect(() => checkEnv({ NODE_ENV: 'development', GOOGLE_CLIENT_SECRET: 'secreto' })).toThrow('Google necesita GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET');
  });

  it('en local el simulador sigue permitido', () => {
    expect(() => checkEnv({ NODE_ENV: 'development', PUBLISH_PROVIDER: 'simulado' })).not.toThrow();
  });

  it('los avisos de la app: las dos llaves o ninguna; en producción, obligatorias', () => {
    expect(() => checkEnv({ ...prod, VAPID_PRIVATE_KEY: undefined })).toThrow('pon las dos o ninguna');
    expect(() => checkEnv({ ...prod, VAPID_PUBLIC_KEY: undefined, VAPID_PRIVATE_KEY: undefined })).toThrow('Faltan VAPID_PUBLIC_KEY y VAPID_PRIVATE_KEY en producción');
    expect(() => checkEnv({ ...prod, VAPID_PUBLIC_KEY: 'mal' })).toThrow('pnpm avisos:llaves');
    expect(() => checkEnv({ NODE_ENV: 'development' })).not.toThrow();
  });

  // El cobro en línea (3a, spec §6): sin PAYMENTS_PROVIDER arranca y no se cobra en línea.
  it('sin PAYMENTS_PROVIDER arranca, en producción y en local', () => {
    expect(() => checkEnv(prod)).not.toThrow();
    expect(() => checkEnv({ NODE_ENV: 'development' })).not.toThrow();
  });

  it('el cobro simulado no arranca en producción, salvo con PAGOS_SIMULADO_PERMITIR=1', () => {
    const llave = 'k'.repeat(32);
    expect(() => checkEnv({ ...prod, PAYMENTS_PROVIDER: 'simulado', PAGOS_SIMULADO_LLAVE: llave })).toThrow('PAYMENTS_PROVIDER=simulado no se permite en producción');
    expect(() => checkEnv({ ...prod, PAYMENTS_PROVIDER: 'simulado', PAGOS_SIMULADO_LLAVE: llave, PAGOS_SIMULADO_PERMITIR: '1' })).not.toThrow();
  });

  it('el cobro simulado pide su llave también en local; conekta pide sus variables; stripe o un valor mal escrito no arrancan', () => {
    expect(() => checkEnv({ NODE_ENV: 'development', PAYMENTS_PROVIDER: 'simulado' })).toThrow('PAYMENTS_PROVIDER=simulado necesita PAGOS_SIMULADO_LLAVE');
    expect(() => checkEnv({ NODE_ENV: 'development', PAYMENTS_PROVIDER: 'simulado', PAGOS_SIMULADO_LLAVE: 'k'.repeat(32) })).not.toThrow();
    expect(() => checkEnv({ ...prod, PAYMENTS_PROVIDER: 'conekta' })).toThrow('PAYMENTS_PROVIDER=conekta necesita CONEKTA_LLAVE_PRIVADA');
    expect(() => checkEnv({ ...prod, PAYMENTS_PROVIDER: 'conekta', ...entornoConekta(llavesAvisoDePrueba().publica) })).not.toThrow();
    expect(() => checkEnv({ NODE_ENV: 'development', PAYMENTS_PROVIDER: 'Simulado' })).toThrow('PAYMENTS_PROVIDER no válido: "Simulado"');
  });
});
