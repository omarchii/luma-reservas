import { describe, expect, it } from 'vitest';
import { limitState } from '@/components/kit/limit-ring';
import { limitedText } from '@/lib/content/schemas';

describe('límite amable', () => {
  it('dentro del límite', () => {
    expect(limitState('hola', 10)).toEqual({ used: 4, max: 10, over: 0, ratio: 0.4, kept: 'hola', extra: '' });
  });
  it('pasado del límite: dice cuánto y separa lo que sobra', () => {
    const s = limitState('abcdefghijkl', 10);
    expect(s.over).toBe(2);
    expect(s.kept).toBe('abcdefghij');
    expect(s.extra).toBe('kl');
    expect(s.ratio).toBe(1);
  });
  it('cuenta letras con acento y emoji como una', () => {
    expect(limitState('añ😊', 3).over).toBe(0);
  });
});

describe('el servidor cuenta igual que el panel', () => {
  it('limitedText cuenta un emoji o una ñ como una letra', () => {
    const s = limitedText('teamRole', { label: 'El rol' });
    expect(s.safeParse('😊'.repeat(20)).success).toBe(true);
    expect(s.safeParse('ñ'.repeat(21)).error?.issues[0].message).toBe('El rol puede tener hasta 20 letras.');
  });
  it('un texto con marcas encimadas ("zalgo") no pasa aunque cuente pocas letras', () => {
    const s = limitedText('teamRole', { label: 'El rol' });
    expect(s.safeParse('a' + '́'.repeat(200)).success).toBe(false);
  });
});
