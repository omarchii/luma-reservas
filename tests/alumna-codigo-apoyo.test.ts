import { describe, expect, it } from 'vitest';
import { NO_LLEGA, OTRO_MANDADO, SPAM_A_LOS, apoyoDelCodigo } from '@/lib/alumna/codigo-apoyo';

const quieta = { otroMandado: false, conNumeros: false, entrando: false, yaSalio: false };

describe('el renglón de apoyo de «Escribe tu código»', () => {
  it('a quién se mandó; a los 15 segundos, que lo busque en Spam; al pedir otro, que lo busque ahí', () => {
    expect(SPAM_A_LOS).toBe(15);
    expect(NO_LLEGA).toBe('¿No llega? Búscalo en Spam.');
    expect(OTRO_MANDADO).toBe('Te mandamos otro. Búscalo en Spam.');
    expect(apoyoDelCodigo({ ...quieta, segundos: 0 })).toBe('correo');
    expect(apoyoDelCodigo({ ...quieta, segundos: 14 })).toBe('correo');
    expect(apoyoDelCodigo({ ...quieta, segundos: 15 })).toBe('spam');
    expect(apoyoDelCodigo({ ...quieta, segundos: 30 })).toBe('spam');
    expect(apoyoDelCodigo({ ...quieta, otroMandado: true, segundos: 2 })).toBe('otro');
  });

  it('lo de Spam espera mientras escribe o mientras dice «Entrando…»; si borra todo, sale', () => {
    expect(apoyoDelCodigo({ ...quieta, conNumeros: true, segundos: 15 })).toBe('correo');
    expect(apoyoDelCodigo({ ...quieta, conNumeros: true, segundos: 30 })).toBe('correo');
    expect(apoyoDelCodigo({ ...quieta, entrando: true, segundos: 20 })).toBe('correo');
    expect(apoyoDelCodigo({ ...quieta, conNumeros: true, entrando: true, segundos: 20 })).toBe('correo');
    // Borró todo y no está entrando.
    expect(apoyoDelCodigo({ ...quieta, segundos: 20 })).toBe('spam');
    // Al pedir otro, su renglón no espera: ya lo dice desde que llega.
    expect(apoyoDelCodigo({ ...quieta, otroMandado: true, conNumeros: true, segundos: 20 })).toBe('otro');
  });

  it('una vez que salió lo de Spam, se queda aunque escriba o diga «Entrando…»', () => {
    const salio = { ...quieta, yaSalio: true };
    expect(apoyoDelCodigo({ ...salio, segundos: 15 })).toBe('spam');
    expect(apoyoDelCodigo({ ...salio, conNumeros: true, segundos: 16 })).toBe('spam');
    expect(apoyoDelCodigo({ ...salio, entrando: true, segundos: 18 })).toBe('spam');
    expect(apoyoDelCodigo({ ...salio, conNumeros: true, entrando: true, segundos: 18 })).toBe('spam');
    // Al pedir otro, su renglón manda aunque Spam ya hubiera salido.
    expect(apoyoDelCodigo({ ...salio, otroMandado: true, conNumeros: true, segundos: 2 })).toBe('otro');
    // Antes de salir, sigue esperando.
    expect(apoyoDelCodigo({ ...quieta, conNumeros: true, segundos: 16 })).toBe('correo');
  });
});
