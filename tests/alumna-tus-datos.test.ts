import { describe, expect, it } from 'vitest';
import { FECHA_VACIA, MESES_NOMBRE } from '@/lib/alumna/fecha-nacimiento';
import { CELULAR_CORTO, CELULAR_REVISA, MARCA_TERMINOS, errorDeCelular, primeroQueFalta, revisarTusDatos, todoVacio } from '@/lib/alumna/tus-datos';
import { profileSchema } from '@/lib/alumna/profile';

const HOY = '2026-12-15';
const fecha = (dia: string, mes: number, anio: string) => ({ dia, mes, mesTexto: mes ? MESES_NOMBRE[mes - 1] : '', anio });
const LLENOS = { name: 'Sofía', lastName: 'Martínez', phone: '998 214 5530', fecha: fecha('14', 3, '1994'), terminos: true, pideTerminos: true };

describe('Tus datos: todo lo que falta, a la vez', () => {
  it('con todo bien, nada', () => {
    expect(revisarTusDatos(LLENOS, HOY)).toEqual({});
  });

  it('con todo vacío, un aviso en cada cosa', () => {
    expect(revisarTusDatos({ name: ' ', lastName: '', phone: '', fecha: FECHA_VACIA, terminos: false, pideTerminos: true }, HOY)).toEqual({
      name: 'Escribe tu nombre.',
      lastName: 'Escribe tu apellido.',
      phone: 'Escribe tu celular.',
      fecha: { partes: ['dia', 'mes', 'anio'], texto: 'Escribe tu fecha de nacimiento.' },
      aceptaTerminos: MARCA_TERMINOS,
    });
  });

  it('el caso del usuario: falta el día y la casilla; solo esas dos', () => {
    expect(revisarTusDatos({ ...LLENOS, fecha: fecha('', 3, '1994'), terminos: false }, HOY)).toEqual({
      fecha: { partes: ['dia'], texto: 'Falta el día.' },
      aceptaTerminos: MARCA_TERMINOS,
    });
  });

  it('una fecha que no existe se dice en el día; quien ya aceptó los Términos no ve la casilla', () => {
    expect(revisarTusDatos({ ...LLENOS, fecha: fecha('31', 4, '1994'), terminos: false, pideTerminos: false }, HOY)).toEqual({ fecha: { partes: ['dia'], texto: 'Abril tiene 30 días.' } });
  });

  it('el celular, con los textos del servidor', () => {
    expect(CELULAR_CORTO).toBe('A tu celular le faltan números: son 10.');
    expect(revisarTusDatos({ ...LLENOS, phone: '998 21' }, HOY)).toEqual({ phone: CELULAR_CORTO });
    expect(revisarTusDatos({ ...LLENOS, phone: '998 21x' }, HOY)).toEqual({ phone: CELULAR_REVISA });
    expect(revisarTusDatos({ ...LLENOS, phone: '+1 415 555 2671' }, HOY)).toEqual({});
  });

  it('un nombre de Google de más de 60 letras, con el texto del servidor', () => {
    expect(revisarTusDatos({ ...LLENOS, lastName: 'x'.repeat(61) }, HOY)).toEqual({ lastName: 'Es muy largo. Usa hasta 60 letras.' });
  });

  it('el celular dice lo mismo que el servidor', () => {
    for (const v of ['', '  ', '998 21', '998 214 5530', '998 21x', '+1 415 555 2671', '+1 305 555', '+1 305 555 0100 1234', 'mi celular', '9'.repeat(41)]) {
      const r = profileSchema.shape.phone.safeParse(v);
      expect(errorDeCelular(v), v).toBe(r.success ? null : r.error.issues[0].message);
    }
  });

  it('el foco va a lo primero que falta, en el orden de la pantalla', () => {
    expect(primeroQueFalta({ phone: 'x', aceptaTerminos: 'y' })).toBe('celular');
    expect(primeroQueFalta({ fecha: { partes: ['mes', 'anio'], texto: 'z' }, aceptaTerminos: 'y' })).toBe('nacimiento-mes');
    expect(primeroQueFalta({ aceptaTerminos: 'y' })).toBe('terminos');
    expect(primeroQueFalta({})).toBeNull();
  });

  it('«todo vacío» solo si cada cosa que se ve tiene su aviso; la casilla cuenta solo si se pide', () => {
    const vacio = { name: '', lastName: '', phone: '', fecha: FECHA_VACIA, terminos: false };
    expect(todoVacio(revisarTusDatos({ ...vacio, pideTerminos: true }, HOY), true)).toBe(true);
    expect(todoVacio(revisarTusDatos({ ...vacio, pideTerminos: false }, HOY), false)).toBe(true);
    expect(todoVacio(revisarTusDatos({ ...vacio, terminos: true, pideTerminos: true }, HOY), true)).toBe(false);
    expect(todoVacio(revisarTusDatos({ ...vacio, name: 'Sofía', pideTerminos: true }, HOY), true)).toBe(false);
    expect(todoVacio({}, false)).toBe(false);
  });
});
