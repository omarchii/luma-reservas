import { describe, expect, it } from 'vitest';
import { stepAt } from '@/components/publish/steps';

describe('stepAt', () => {
  it('va al paso que toca según el tiempo desde que empezó la publicación', () => {
    expect(stepAt(0)).toBe(0);
    expect(stepAt(1500)).toBe(1);
    expect(stepAt(5000)).toBe(2);
  });
});
