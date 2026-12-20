import { describe, expect, it } from 'vitest';
import {
  FECHA_VACIA,
  MESES_NOMBRE,
  avisoDeFecha,
  diasDelMes,
  faltaDeFecha,
  fechaIso,
  mesAlSalir,
  mesesPosibles,
  partesDeIso,
  prefijoDeAnio,
  teclearAnio,
  teclearDia,
  teclearMes,
} from '@/lib/alumna/fecha-nacimiento';

const HOY = '2026-12-15';
const f = (dia: string, mes: number, anio: string) => ({ dia, mes, mesTexto: mes ? MESES_NOMBRE[mes - 1] : '', anio });

describe('la fecha de nacimiento en tres campos', () => {
  it('los días de cada mes; febrero sin año puede ser bisiesto', () => {
    expect(diasDelMes(0)).toBe(31);
    expect(diasDelMes(4)).toBe(30);
    expect(diasDelMes(2)).toBe(29);
    expect(diasDelMes(2, 1995)).toBe(28);
    expect(diasDelMes(2, 2000)).toBe(29);
    expect(diasDelMes(2, 1900)).toBe(28);
  });

  it('el mes acepta «9», «09», «sep» y «septiembre»; con «1» espera; «0» abre del 1 al 9', () => {
    expect(mesesPosibles('9')).toEqual([9]);
    expect(mesesPosibles('09')).toEqual([9]);
    expect(mesesPosibles('sep')).toEqual([9]);
    expect(mesesPosibles('Septiembre')).toEqual([9]);
    expect(mesesPosibles('1')).toEqual([1, 10, 11, 12]);
    expect(mesesPosibles('0')).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(mesesPosibles('ma')).toEqual([3, 5]);
    expect(mesesPosibles('')).toHaveLength(12);
    expect(mesesPosibles('13')).toEqual([]);
    expect(mesesPosibles('00')).toEqual([]);
    expect(mesesPosibles('x')).toEqual([]);
  });

  it('teclear el mes: lo que ya es uno solo se escoge; con una letra, la lista; lo que no puede ser no entra', () => {
    expect(teclearMes('9')).toEqual({ acepta: true, mes: 9, texto: 'Septiembre', lista: null });
    expect(teclearMes('sep')).toEqual({ acepta: true, mes: 9, texto: 'Septiembre', lista: null });
    expect(teclearMes('s')).toEqual({ acepta: true, mes: 0, texto: 's', lista: [9] });
    expect(teclearMes('1')).toEqual({ acepta: true, mes: 0, texto: '1', lista: [1, 10, 11, 12] });
    expect(teclearMes('12')).toEqual({ acepta: true, mes: 12, texto: 'Diciembre', lista: null });
    expect(teclearMes('13')).toEqual({ acepta: false });
    expect(teclearMes('Marzoo')).toEqual({ acepta: false });
    expect(teclearMes('')).toEqual({ acepta: true, mes: 0, texto: '', lista: null });
  });

  it('al salir del mes: uno solo se escoge, y «1» es enero', () => {
    expect(mesAlSalir('s')).toBe(9);
    expect(mesAlSalir('1')).toBe(1);
    expect(mesAlSalir('ma')).toBeNull();
    expect(mesAlSalir('')).toBeNull();
  });

  it('teclear el día: 1 a 31 y limitado al mes; al completarlo pasa al mes', () => {
    expect(teclearDia('1', 0, '')).toEqual({ valor: '1', acepta: true, pasa: false });
    expect(teclearDia('14', 0, '')).toEqual({ valor: '14', acepta: true, pasa: true });
    expect(teclearDia('5', 0, '')).toEqual({ valor: '5', acepta: true, pasa: true });
    expect(teclearDia('32', 0, '')).toEqual({ valor: '3', acepta: false, pasa: false });
    expect(teclearDia('00', 0, '')).toEqual({ valor: '0', acepta: false, pasa: false });
    expect(teclearDia('31', 4, '')).toEqual({ valor: '3', acepta: false, pasa: false });
    expect(teclearDia('29', 2, '1995')).toEqual({ valor: '2', acepta: false, pasa: false });
    expect(teclearDia('29', 2, '')).toEqual({ valor: '29', acepta: true, pasa: true });
    expect(teclearDia('1a', 0, '')).toEqual({ valor: '1', acepta: true, pasa: false });
  });

  it('teclear el año: de 1900 a hoy, y lo que no puede llegar a serlo no entra', () => {
    expect(prefijoDeAnio('19', 2026)).toBe(true);
    expect(prefijoDeAnio('203', 2026)).toBe(false);
    expect(prefijoDeAnio('18', 2026)).toBe(false);
    expect(teclearAnio('1994', 2026)).toEqual({ valor: '1994', acepta: true, completo: true });
    expect(teclearAnio('2031', 2026)).toEqual({ valor: '20', acepta: false, completo: false });
    expect(teclearAnio('2027', 2026)).toEqual({ valor: '202', acepta: false, completo: false });
    expect(teclearAnio('3', 2026)).toEqual({ valor: '', acepta: false, completo: false });
    expect(teclearAnio('19', 2026)).toEqual({ valor: '19', acepta: true, completo: false });
  });

  it('lo que dice mientras escribe: el día que no cabe en el mes, o una fecha que todavía no llega', () => {
    expect(avisoDeFecha(f('31', 4, '1994'), HOY)).toEqual({ campo: 'dia', texto: 'Abril tiene 30 días.' });
    expect(avisoDeFecha(f('29', 2, '1995'), HOY)).toEqual({ campo: 'dia', texto: 'Febrero de 1995 tiene 28 días.' });
    expect(avisoDeFecha(f('30', 2, ''), HOY)).toEqual({ campo: 'dia', texto: 'Febrero tiene 29 días.' });
    expect(avisoDeFecha(f('16', 12, '2026'), HOY)).toEqual({ campo: 'anio', texto: 'Esa fecha todavía no llega.' });
    expect(avisoDeFecha(f('15', 12, '2026'), HOY)).toBeNull();
    expect(avisoDeFecha(f('14', 3, '1994'), HOY)).toBeNull();
  });

  it('al tocar el botón: qué parte falta', () => {
    expect(faltaDeFecha(FECHA_VACIA)).toEqual({ partes: ['dia', 'mes', 'anio'], texto: 'Escribe tu fecha de nacimiento.' });
    expect(faltaDeFecha(f('', 3, '1994'))).toEqual({ partes: ['dia'], texto: 'Falta el día.' });
    expect(faltaDeFecha(f('14', 0, '1994'))).toEqual({ partes: ['mes'], texto: 'Falta el mes.' });
    expect(faltaDeFecha(f('14', 3, '19'))).toEqual({ partes: ['anio'], texto: 'Falta el año.' });
    expect(faltaDeFecha({ ...f('14', 0, '1994'), mesTexto: 'ma' })).toEqual({ partes: ['mes'], texto: 'Falta el mes.' });
    expect(faltaDeFecha(f('14', 3, '1994'))).toBeNull();
  });

  it('con dos partes vacías se marcan las dos y se dice la primera (respuesta del usuario al plan)', () => {
    expect(faltaDeFecha(f('', 0, '1994'))).toEqual({ partes: ['dia', 'mes'], texto: 'Falta el día.' });
    expect(faltaDeFecha(f('14', 0, ''))).toEqual({ partes: ['mes', 'anio'], texto: 'Falta el mes.' });
    expect(faltaDeFecha(f('', 3, ''))).toEqual({ partes: ['dia', 'anio'], texto: 'Falta el día.' });
  });

  it('se junta y se parte', () => {
    expect(fechaIso(f('4', 5, '1995'))).toBe('1995-05-04');
    expect(fechaIso(f('', 5, '1995'))).toBe('');
    expect(fechaIso(f('14', 3, '95'))).toBe('');
    expect(partesDeIso('1995-03-14')).toEqual({ dia: '14', mes: 3, mesTexto: 'Marzo', anio: '1995' });
    expect(partesDeIso('2000-12-01')).toEqual({ dia: '1', mes: 12, mesTexto: 'Diciembre', anio: '2000' });
    expect(partesDeIso(null)).toEqual(FECHA_VACIA);
  });
});
