import { describe, expect, it } from 'vitest';
import { passwordRules } from '@/lib/password-rules';

describe('passwordRules', () => {
  it('menos de 8 no pasa', () => {
    expect(passwordRules('pilates')).toEqual({ length: false, ok: false });
  });
  it('8 o más pasa, sin pedir números ni letras (lo mismo que el servidor)', () => {
    expect(passwordRules('reformer')).toEqual({ length: true, ok: true });
    expect(passwordRules('12345678').ok).toBe(true);
    expect(passwordRules('prueba-e2e-123').ok).toBe(true);
  });
});
