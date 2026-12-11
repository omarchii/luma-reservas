import { describe, expect, it } from 'vitest';
import { seLlamanIgual, textoQuedan, textoUsa } from '@/lib/panel/quedan';

const con = (quedan: number) => ({ tipo: 'clases', paquete: '12 clases', quedan }) as const;

describe('cuántas clases le quedan, en palabras', () => {
  it('bajo su nombre: su paquete y lo que le queda', () => {
    expect(textoQuedan(con(9))).toBe('12 clases · le quedan 9');
    expect(textoQuedan({ ...con(1), paquete: 'Clase muestra' })).toBe('Clase muestra · le queda 1');
    expect(textoQuedan({ tipo: 'ilimitado' })).toBe('Ilimitado');
    expect(textoQuedan({ tipo: 'sin-clases', otroDia: false })).toBe('Sin clases');
    expect(textoQuedan({ tipo: 'sin-clases', otroDia: true })).toBe('Sin clases para este día');
  });
  it('junto al botón: cuántas le quedarán; con Ilimitado o sin clases no se dice', () => {
    expect(textoUsa(con(9))).toBe('Usa 1 clase de su paquete; le quedarán 8.');
    expect(textoUsa(con(2))).toBe('Usa 1 clase de su paquete; le quedará 1.');
    expect(textoUsa(con(1))).toBe('Usa 1 clase de su paquete; le quedarán 0.');
    expect(textoUsa({ tipo: 'ilimitado' })).toBeNull();
    expect(textoUsa({ tipo: 'sin-clases', otroDia: true })).toBeNull();
  });
  it('las que se llaman igual, sin contar acentos ni mayúsculas', () => {
    const a = (id: string, name: string, lastName: string) => ({ id, name, lastName });
    expect([...seLlamanIgual([a('1', 'Ana', 'Pérez'), a('2', 'ana', 'Perez '), a('3', 'Ana', 'Ruiz')])]).toEqual(['1', '2']);
  });
});
