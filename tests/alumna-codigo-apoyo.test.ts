import { describe, expect, it } from 'vitest';
import { NO_LLEGA, OTRO_MANDADO, SPAM_A_LOS, apoyoDelCodigo } from '@/lib/alumna/codigo-apoyo';

describe('el renglón de apoyo de «Escribe tu código»', () => {
  it('a quién se mandó; a los 15 segundos, que lo busque en Spam; al pedir otro, que lo busque ahí', () => {
    expect(SPAM_A_LOS).toBe(15);
    expect(NO_LLEGA).toBe('¿No llega? Búscalo en Spam.');
    expect(OTRO_MANDADO).toBe('Te mandamos otro. Búscalo en Spam.');
    expect(apoyoDelCodigo({ otroMandado: false, segundos: 0 })).toBe('correo');
    expect(apoyoDelCodigo({ otroMandado: false, segundos: 14 })).toBe('correo');
    expect(apoyoDelCodigo({ otroMandado: false, segundos: 15 })).toBe('spam');
    expect(apoyoDelCodigo({ otroMandado: false, segundos: 30 })).toBe('spam');
    expect(apoyoDelCodigo({ otroMandado: true, segundos: 2 })).toBe('otro');
  });
});
