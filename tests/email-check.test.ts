import { describe, expect, it } from 'vitest';
import { checkEmail } from '@/lib/email-check';

describe('checkEmail', () => {
  it('vacío pide el correo', () => {
    expect(checkEmail('   ')).toBe('Escribe tu correo.');
  });
  it('incompleto dice cómo debe verse', () => {
    expect(checkEmail('ximena@prueba')).toMatch(/nombre@correo\.com/);
    expect(checkEmail('ximena prueba.mx')).toMatch(/nombre@correo\.com/);
  });
  it('completo pasa', () => {
    expect(checkEmail(' ximena@prueba.mx ')).toBeNull();
  });
});
