import { describe, expect, it } from 'vitest';
import { botonDeFechas, conBorrador, opcionesDePeriodo, ponerFecha, yaSeVe } from '@/lib/panel/reportes/opciones-periodo';
import { periodoDe, type Seleccion } from '@/lib/reportes/periodo-fechas';

const HOY = '2027-03-12'; // viernes, el día del dibujo
const MESES = ['2027-02-01', '2027-01-01'];
const per = (s: Seleccion, hoy = HOY) => periodoDe(s, hoy)!;
const puesta = (s: Seleccion, hoy = HOY, meses = MESES) =>
  opcionesDePeriodo(per(s, hoy), hoy, meses)
    .opciones.filter((o) => o.puesta)
    .map((o) => [o.nombre, o.frase]);

describe('la lista de periodos', () => {
  it('trae la semana, el mes, los meses con clases y las dos fechas', () => {
    expect(opcionesDePeriodo(per({ tipo: 'mes', dia: HOY }), HOY, MESES).opciones.map((o) => [o.nombre, o.frase])).toEqual([
      ['Esta semana', 'Del 8 al 14 de marzo'],
      ['Este mes', 'Marzo'],
      ['Febrero', ''],
      ['Enero', ''],
      ['Otras fechas', 'Tú escoges los dos días'],
    ]);
  });
  it('marca el que se ve, y solo ese', () => {
    expect(puesta({ tipo: 'mes', dia: HOY })).toEqual([['Este mes', 'Marzo']]);
    expect(puesta({ tipo: 'semana', dia: HOY })).toEqual([['Esta semana', 'Del 8 al 14 de marzo']]);
    expect(puesta({ tipo: 'mes', dia: '2027-02-01' })).toEqual([['Febrero', '']]);
    expect(puesta({ tipo: 'fechas', desde: '2027-02-15', hasta: '2027-03-05' })).toEqual([['Otras fechas', 'Del 15 de febrero al 5 de marzo']]);
  });
  it('una semana que ya pasó y unas fechas que siguen después de hoy se leen en «Otras fechas», completas', () => {
    expect(puesta({ tipo: 'semana', dia: '2027-03-03' })).toEqual([['Otras fechas', 'Del 1 al 7 de marzo']]);
    expect(puesta({ tipo: 'fechas', desde: '2027-03-01', hasta: '2027-03-31' })).toEqual([['Otras fechas', 'Del 1 al 31 de marzo']]);
  });
  it('un mes que ya no cabe en la lista va en «Otro mes», con su nombre', () => {
    const meses = Array.from({ length: 12 }, (_, i) => `2027-${String(12 - i).padStart(2, '0')}-01`);
    expect(puesta({ tipo: 'mes', dia: '2027-03-01' }, '2028-01-14', meses)).toEqual([['Otro mes', 'Marzo de 2027']]);
    expect(puesta({ tipo: 'mes', dia: '2027-12-01' }, '2028-01-14', meses)).toEqual([['Diciembre de 2027', '']]);
    // Sin «Otro mes», un mes sin clases que llegó por una liga no marca ninguna.
    expect(puesta({ tipo: 'mes', dia: '2026-11-01' })).toEqual([]);
  });
  it('escoger lo que ya se ve no cambia nada', () => {
    const este = per({ tipo: 'mes', dia: HOY });
    expect(yaSeVe(este, null)).toBe(true);
    expect(yaSeVe(este, { tipo: 'mes', dia: '2027-02-01' })).toBe(false);
    expect(yaSeVe(per({ tipo: 'semana', dia: HOY }), { tipo: 'semana', dia: '2027-03-08' })).toBe(true);
    expect(yaSeVe(per({ tipo: 'fechas', desde: '2027-03-01', hasta: '2027-03-31' }), { tipo: 'fechas', desde: '2027-03-01', hasta: '2027-03-31' })).toBe(true);
  });
});

describe('las dos fechas', () => {
  it('ninguna pasa de hoy ni se acepta una que no existe', () => {
    const f = { desde: '2027-03-01', hasta: '' };
    expect(ponerFecha(f, 'hasta', '2027-03-13', HOY)).toBe(f);
    expect(ponerFecha(f, 'hasta', '2027-02-30', HOY)).toBe(f);
    expect(ponerFecha(f, 'hasta', HOY, HOY)).toEqual({ desde: '2027-03-01', hasta: HOY });
  });
  it('si quedan al revés, manda la que se acaba de escoger y la otra se vuelve a escoger', () => {
    expect(ponerFecha({ desde: '2027-02-10', hasta: '2027-02-20' }, 'desde', '2027-03-01', HOY)).toEqual({ desde: '2027-03-01', hasta: '' });
    expect(ponerFecha({ desde: '2027-02-10', hasta: '2027-02-20' }, 'hasta', '2027-02-01', HOY)).toEqual({ desde: '', hasta: '2027-02-01' });
  });
  it('mientras se teclea: a medias o después de hoy cuenta como vacía; las fechas ya puestas no cambian', () => {
    const f = { desde: '2027-02-10', hasta: '2027-02-20' };
    expect(conBorrador(f, 'hasta', '', HOY)).toEqual({ desde: '2027-02-10', hasta: '' });
    expect(conBorrador(f, 'hasta', '2027-03-13', HOY)).toEqual({ desde: '2027-02-10', hasta: '' });
    expect(conBorrador(f, 'hasta', '0002-03-05', HOY)).toEqual({ desde: '', hasta: '0002-03-05' });
    expect(conBorrador(f, 'hasta', '2027-03-05', HOY)).toEqual({ desde: '2027-02-10', hasta: '2027-03-05' });
    expect(f).toEqual({ desde: '2027-02-10', hasta: '2027-02-20' });
  });
  it('el botón dice qué se va a ver', () => {
    expect(botonDeFechas({ desde: '2027-03-01', hasta: '' }, HOY)).toEqual({ texto: 'Escoge los dos días', listo: false, largo: false });
    expect(botonDeFechas({ desde: '2027-02-15', hasta: '2027-03-05' }, HOY)).toEqual({ texto: 'Ver del 15 de febrero al 5 de marzo', listo: true, largo: false });
    expect(botonDeFechas({ desde: '2027-03-05', hasta: '2027-03-05' }, HOY).texto).toBe('Ver el 5 de marzo');
  });
  it('un año justo cabe; un día más, no', () => {
    expect(botonDeFechas({ desde: '2026-03-12', hasta: HOY }, HOY)).toMatchObject({ listo: true, largo: false }); // 366 días
    expect(botonDeFechas({ desde: '2026-03-11', hasta: HOY }, HOY)).toEqual({ texto: 'Ver estas fechas', listo: false, largo: true });
  });
});
