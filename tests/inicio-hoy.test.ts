import { describe, expect, it, vi } from 'vitest';

// Fuera de una petición `cache` de React no guarda nada; aquí uno que sí guarda, como dentro de una petición.
vi.mock('react', async (importOriginal) => {
  const real = await importOriginal<typeof import('react')>();
  const cache = <A extends unknown[], R>(fn: (...args: A) => R) => {
    const guardado = new Map<string, R>();
    return (...args: A) => {
      const llave = JSON.stringify(args);
      if (!guardado.has(llave)) guardado.set(llave, fn(...args));
      return guardado.get(llave)!;
    };
  };
  return { ...real, cache };
});

const { unaVez } = await import('@/lib/equipo/inicio/hoy');

describe('unaVez, dentro de una petición', () => {
  it('la misma llave lee una vez; otra persona u otra fecha vuelve a leer', async () => {
    const leer = vi.fn(async () => ['clases']);
    const a = unaVez('dia:ana:2026-12-09', leer);
    const b = unaVez('dia:ana:2026-12-09', leer);
    expect(a).toBe(b);
    expect(await b).toEqual(['clases']);
    expect(leer).toHaveBeenCalledTimes(1);
    await unaVez('dia:bea:2026-12-09', leer);
    await unaVez('dia:ana:2026-12-10', leer);
    expect(leer).toHaveBeenCalledTimes(3);
  });
});
