import { afterEach, describe, expect, it, vi } from 'vitest';
import { DESKTOP_MQ, REDUCED_MOTION_MQ, isDesktop, prefersReducedMotion } from '@/lib/breakpoints';

afterEach(() => vi.unstubAllGlobals());
const conVentana = (hits: string[]) => vi.stubGlobal('window', { matchMedia: (q: string) => ({ matches: hits.includes(q) }) });

describe('breakpoints', () => {
  it('la computadora empieza en 64rem', () => {
    expect(DESKTOP_MQ).toBe('(width >= 64rem)');
    conVentana([DESKTOP_MQ]);
    expect(isDesktop()).toBe(true);
    conVentana([]);
    expect(isDesktop()).toBe(false);
  });
  it('menos movimiento', () => {
    expect(REDUCED_MOTION_MQ).toBe('(prefers-reduced-motion: reduce)');
    conVentana([REDUCED_MOTION_MQ]);
    expect(prefersReducedMotion()).toBe(true);
  });
});
