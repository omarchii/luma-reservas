import { describe, expect, it, vi } from 'vitest';
import { memoConTope } from '@/lib/memo-con-tope';

describe('memoConTope: lo hecho por clave, con tope', () => {
  it('pasado el tope sale la que lleva más tiempo sin pedirse', async () => {
    const hacer = vi.fn(async (k: string) => `v-${k}`);
    const memo = memoConTope(2, hacer);
    await memo('a');
    await memo('b');
    await memo('a'); // «a» se pidió hace poco: la más vieja es «b»
    await memo('c');
    expect(hacer).toHaveBeenCalledTimes(3);
    await memo('a');
    await memo('c');
    expect(hacer).toHaveBeenCalledTimes(3);
    await memo('b');
    expect(hacer).toHaveBeenCalledTimes(4);
  });

  it('lo que `guardar` rechaza no se queda; los fallos tampoco', async () => {
    let n = 0;
    const hacer = vi.fn(async (k: string) => {
      n++;
      if (k === 'falla' && n === 1) throw new Error('no');
      return k === 'nada' ? null : k;
    });
    const memo = memoConTope(5, hacer, (v) => v !== null);
    await expect(memo('falla')).rejects.toThrow('no');
    expect(await memo('falla')).toBe('falla');
    expect(await memo('nada')).toBeNull();
    expect(await memo('nada')).toBeNull();
    expect(hacer).toHaveBeenCalledTimes(4);
    memo.vaciar();
    await memo('falla');
    expect(hacer).toHaveBeenCalledTimes(5);
  });
});
