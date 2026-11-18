import { describe, expect, it } from 'vitest';
import { createRateLimiter } from '@/lib/rate-limit';

describe('createRateLimiter', () => {
  it('deja pasar hasta el límite por ventana y luego vuelve a empezar', () => {
    const allow = createRateLimiter(2, 1000);
    expect([allow('a', 0), allow('a', 10), allow('a', 20), allow('b', 20)]).toEqual([true, true, false, true]);
    expect(allow('a', 1001)).toBe(true);
  });

  it('una llave usada después de la avalancha conserva su conteo', () => {
    const allow = createRateLimiter(2, 1_000_000);
    for (let i = 0; i < 6000; i++) allow(`nueva-${i}`, i);
    allow('real', 6000);
    allow('real', 6001);
    for (let i = 0; i < 500; i++) allow(`otra-${i}`, 6002 + i);
    expect(allow('real', 7000)).toBe(false);
  });

  it('al pasar el tope quita en bloque las más viejas', () => {
    const allow = createRateLimiter(2, 1_000_000);
    for (let i = 0; i < 5000; i++) allow(`k-${i}`, i);
    allow('nueva', 6000);
    expect(allow.size()).toBeLessThanOrEqual(4001);
    expect(allow('nueva', 6001)).toBe(true);
  });
});
