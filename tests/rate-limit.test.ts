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

describe('apartar', () => {
  const HORA = 60 * 60_000;
  const aparta = (l: ReturnType<typeof createRateLimiter>, now: number) => {
    const r = l.apartar('a', now);
    if (!r.ok) throw new Error('no había lugar');
    return r;
  };

  it('dice cuándo se libera, y a esa hora vuelve a dejar', () => {
    const l = createRateLimiter(2, HORA);
    aparta(l, 0);
    aparta(l, 10);
    expect(l.apartar('a', 20)).toEqual({ ok: false, libre: HORA });
    // Lo que no cupo no cuenta ni alarga la espera.
    expect(l.apartar('a', HORA - 1)).toEqual({ ok: false, libre: HORA });
    expect(l.apartar('b', 20).ok).toBe(true);
    expect(l.apartar('a', HORA).ok).toBe(true);
  });

  it('lo devuelto se puede volver a usar, una sola vez', () => {
    const l = createRateLimiter(2, HORA);
    aparta(l, 0);
    const segundo = aparta(l, 10);
    expect(l.apartar('a', 20).ok).toBe(false);
    segundo.devolver();
    segundo.devolver();
    expect(l.apartar('a', 30).ok).toBe(true);
    expect(l.apartar('a', 40).ok).toBe(false);
  });

  it('devolver tarde no le quita nada a la hora que sigue', () => {
    const l = createRateLimiter(1, HORA);
    const vieja = aparta(l, 0);
    aparta(l, HORA + 5);
    vieja.devolver();
    expect(l.apartar('a', HORA + 10)).toEqual({ ok: false, libre: 2 * HORA + 5 });
  });

  it('si se devuelve todo, la hora empieza con el siguiente', () => {
    const l = createRateLimiter(1, HORA);
    aparta(l, 0).devolver();
    aparta(l, 500);
    expect(l.apartar('a', 600)).toEqual({ ok: false, libre: HORA + 500 });
  });
});
