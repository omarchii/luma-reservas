import { describe, expect, it } from 'vitest';
import { createRateLimiter } from '@/lib/rate-limit';

describe('createRateLimiter', () => {
  it('deja pasar hasta el límite por ventana y luego vuelve a empezar', () => {
    const allow = createRateLimiter(2, 1000);
    expect([allow('a', 0), allow('a', 10), allow('a', 20), allow('b', 20)]).toEqual([true, true, false, true]);
    expect(allow('a', 1001)).toBe(true);
  });
});
