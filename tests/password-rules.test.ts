import { describe, expect, it } from 'vitest';
import { passwordRules } from '@/lib/password-rules';

describe('passwordRules', () => {
  it('corta o sin número no pasa', () => {
    expect(passwordRules('pilates')).toEqual({ length: false, mix: false, ok: false });
    expect(passwordRules('reformerpilates')).toEqual({ length: true, mix: false, ok: false });
    expect(passwordRules('12345678')).toEqual({ length: true, mix: false, ok: false });
  });
  it('8 o más con letra y número pasa (también con acentos y signos)', () => {
    expect(passwordRules('prueba-e2e-123').ok).toBe(true);
    expect(passwordRules('ñandú2026').ok).toBe(true);
  });
});
