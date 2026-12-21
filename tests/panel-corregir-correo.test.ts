import { describe, expect, it } from 'vitest';
import { cambiosDeDatos, type DatosACorregir } from '@/lib/panel/alumnas/secciones';

const con = (email: string): DatosACorregir => ({ name: 'May', lastName: 'Prueba', phone: '', email });

describe('cambiosDeDatos: el correo', () => {
  it('guardado con mayúsculas y corregido a minúsculas: sí es un cambio (con mayúsculas no puede entrar con su código)', () => {
    expect(cambiosDeDatos(con('May@ejemplo.mx'), con('may@ejemplo.mx'))).toEqual({ email: 'may@ejemplo.mx' });
  });
  it('guardado con mayúsculas y sin tocarlo: no cambia (no se le avisa a nadie)', () => {
    expect(cambiosDeDatos(con('May@ejemplo.mx'), con('May@ejemplo.mx'))).toEqual({});
  });
  it('guardado en minúsculas y escrito con mayúsculas o espacios: es el mismo', () => {
    expect(cambiosDeDatos(con('may@ejemplo.mx'), con(' May@Ejemplo.mx '))).toEqual({});
  });
  it('otro correo: cambia', () => {
    expect(cambiosDeDatos(con('may@ejemplo.mx'), con('otra@ejemplo.mx'))).toEqual({ email: 'otra@ejemplo.mx' });
  });
});
