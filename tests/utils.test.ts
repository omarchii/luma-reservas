import { describe, expect, it } from 'vitest';
import { cn } from '@/lib/utils';

describe('cn con las sombras y radios con nombre', () => {
  it('una sombra después reemplaza al anillo, como con la forma suelta', () => {
    expect(cn('shadow-line-ring', 'shadow-[0_0_0_3px_var(--em)]')).toBe('shadow-[0_0_0_3px_var(--em)]');
    expect(cn('shadow-line-ring', 'shadow-none')).toBe('shadow-none');
    expect(cn('shadow-card', 'shadow-win')).toBe('shadow-win');
    expect(cn('shadow-card', 'shadow-em')).toBe('shadow-card shadow-em');
    expect(cn('shadow-up', 'shadow-none')).toBe('shadow-none');
  });
  it('el anillo no se toma por color', () => {
    expect(cn('shadow-line-ring', 'shadow-em')).toBe('shadow-line-ring shadow-em');
  });
  it('rounded-card es un radio', () => {
    expect(cn('rounded-lg', 'rounded-card')).toBe('rounded-card');
  });
});
