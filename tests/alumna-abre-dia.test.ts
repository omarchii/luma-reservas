import { describe, expect, it } from 'vitest';
import { abreDiaTexto, abreElDia } from '@/lib/alumna/fechas';

describe('«Abre…» de un día que todavía no abre (crítica 1, 2b)', () => {
  // Como el dibujo: hoy es martes 15 de diciembre y los días se abren 7 antes.
  const HOY = '2026-12-15';
  it('la fecha es la de la clase menos abreDias, la misma cuenta de `abreEl`', () => {
    expect(abreElDia('2026-12-23', 7)).toBe('2026-12-16');
    expect(abreElDia('2027-01-03', 7)).toBe('2026-12-27');
  });
  it('mañana, o el día corto; en computadora con «el»', () => {
    expect(abreDiaTexto('2026-12-23', 7, HOY)).toEqual({ manana: true, nombre: 'mié', num: '16', dia: 'mié 16', diaPc: 'el mié 16' });
    expect(abreDiaTexto('2026-12-24', 7, HOY)).toEqual({ manana: false, nombre: 'jue', num: '17', dia: 'jue 17', diaPc: 'el jue 17' });
    expect(abreDiaTexto('2026-12-26', 7, HOY)).toMatchObject({ manana: false, dia: 'sáb 19' });
    expect(abreDiaTexto('2026-12-28', 7, HOY)).toMatchObject({ dia: 'lun 21' });
    // El número sin cero delante: a lo angosto la columna dice «Abre 3».
    expect(abreDiaTexto('2027-01-10', 7, '2026-12-30')).toMatchObject({ nombre: 'dom', num: '3' });
  });
  it('cruzando el año y con abreDias de 1', () => {
    expect(abreDiaTexto('2027-01-07', 7, '2026-12-30')).toEqual({ manana: true, nombre: 'jue', num: '31', dia: 'jue 31', diaPc: 'el jue 31' });
    expect(abreDiaTexto('2026-12-17', 1, HOY)).toEqual({ manana: true, nombre: 'mié', num: '16', dia: 'mié 16', diaPc: 'el mié 16' });
  });
});
