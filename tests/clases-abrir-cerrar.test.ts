import { describe, expect, it } from 'vitest';
import { alAbrirClase, alCerrarClase } from '@/lib/panel/clases/direccion';

// Cómo se abre y se cierra una clase (contrato de A5): `aqui` es la clase que tiene el día justo detrás en el historial.
describe('abrir y cerrar una clase deja siempre el día', () => {
  it('desde el día: entra al historial y cerrarla regresa', () => {
    expect(alAbrirClase({ aqui: null, abierta: null, nueva: 'a' })).toEqual({ como: 'push', aqui: 'a' });
    expect(alCerrarClase({ aqui: 'a', abierta: 'a' })).toBe('back');
  });
  it('si se llegó directo, cerrarla pone el día en su lugar', () => {
    expect(alCerrarClase({ aqui: null, abierta: 'a' })).toBe('replace');
  });
  it('con A abierta desde el día y B abierta por un aviso, cerrar B no regresa a A', () => {
    expect(alCerrarClase({ aqui: 'a', abierta: 'b' })).toBe('replace');
  });
  it('al cambiar de clase se queda en su lugar; regresa solo si la de antes se abrió aquí', () => {
    expect(alAbrirClase({ aqui: 'a', abierta: 'a', nueva: 'b' })).toEqual({ como: 'replace', aqui: 'b' });
    expect(alAbrirClase({ aqui: null, abierta: 'a', nueva: 'b' })).toEqual({ como: 'replace', aqui: null });
    expect(alAbrirClase({ aqui: 'a', abierta: 'b', nueva: 'c' })).toEqual({ como: 'replace', aqui: null });
  });
  it('con una clase en la dirección que no se ve (un aviso viejo), no hay ninguna abierta: entra al historial', () => {
    expect(alAbrirClase({ aqui: null, abierta: null, nueva: 'b' }).como).toBe('push');
  });
});
