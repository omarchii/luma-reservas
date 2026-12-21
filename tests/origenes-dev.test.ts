import { afterEach, describe, expect, it, vi } from 'vitest';
import { origenesDeDesarrollo } from '@/lib/origenes-dev';

describe('allowedDevOrigins, solo en desarrollo (Q4a, pregunta 11)', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('en producción no da nada, aunque la variable esté puesta', () => {
    expect(origenesDeDesarrollo({ NODE_ENV: 'production', TUNELES_DEV: 'a.trycloudflare.com' })).toBeUndefined();
  });

  it('sin la variable, o con ella vacía, no da nada', () => {
    expect(origenesDeDesarrollo({ NODE_ENV: 'development' })).toBeUndefined();
    expect(origenesDeDesarrollo({ NODE_ENV: 'development', TUNELES_DEV: ' , ' })).toBeUndefined();
  });

  it('en desarrollo, las direcciones del .env, sin espacios ni vacías', () => {
    expect(origenesDeDesarrollo({ NODE_ENV: 'development', TUNELES_DEV: 'a.trycloudflare.com, b.trycloudflare.com,' })).toEqual(['a.trycloudflare.com', 'b.trycloudflare.com']);
  });

  it('la configuración de producción no trae `allowedDevOrigins` y sus cabeceras no cambian', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('TUNELES_DEV', 'a.trycloudflare.com');
    vi.resetModules();
    const { default: config } = await import('../next.config');
    expect('allowedDevOrigins' in config).toBe(false);
    const conVariable = await config.headers!(); // con TUNELES_DEV todavía puesta
    vi.unstubAllEnvs();
    vi.stubEnv('NODE_ENV', 'production');
    vi.resetModules();
    const { default: sinVariable } = await import('../next.config');
    expect(conVariable).toEqual(await sinVariable.headers!());
  });

  it('en desarrollo, con la variable, la configuración sí la trae', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('TUNELES_DEV', 'a.trycloudflare.com');
    vi.resetModules();
    const { default: config } = await import('../next.config');
    expect(config.allowedDevOrigins).toEqual(['a.trycloudflare.com']);
  });
});
