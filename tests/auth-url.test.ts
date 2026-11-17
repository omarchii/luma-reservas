import { afterEach, describe, expect, it, vi } from 'vitest';
import { authBaseUrl } from '@/lib/auth';

afterEach(() => vi.unstubAllEnvs());

describe('authBaseUrl', () => {
  it('en producción exige BETTER_AUTH_URL', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('BETTER_AUTH_URL', '');
    expect(() => authBaseUrl()).toThrow('Falta BETTER_AUTH_URL en producción');
  });
  it('en producción devuelve la URL si existe', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('BETTER_AUTH_URL', 'https://admin.luma.mx');
    expect(authBaseUrl()).toBe('https://admin.luma.mx');
  });
  it('fuera de producción puede faltar', () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('BETTER_AUTH_URL', '');
    expect(authBaseUrl()).toBeUndefined();
  });
});
