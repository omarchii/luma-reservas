import { describe, expect, it } from 'vitest';
import { studioDate } from '@/lib/booking/time';
import { periodosHasta } from '@/lib/nomina/periodos';
import type { Calendario, Frecuencia, Salida, Sueldo, SueldoEscrito, Tarifa } from '@/lib/nomina/tipos';
import { diasFuera, sueldoDe, tarifaDe, type DatosSueldo } from '@/lib/nomina/vigente';

let o = 0;
const F = (coachId: string | null, cada: Frecuencia['cada'], desde: string | null = null): Frecuencia => ({ id: `f${++o}`, orden: o, coachId, cada, desde });
const S = (cada: Sueldo['cada'], cents: number | null, desde: string | null, dia: string): Sueldo => ({ id: `s${++o}`, orden: o, coachId: 'a', cada, cents, desde, dia });
const T = (cents: number | null, desde: string, hasta: string | null = null): Tarifa => ({ id: `t${++o}`, orden: o, coachId: 'a', cents, desde, hasta });
const cal = (inicio: string, ...frecuencias: Frecuencia[]): Calendario => ({ inicio, frecuencias });
const sal = (salio: string, volvio: string | null): Salida => ({ coachId: 'a', salio, volvio });
const de = (c: Calendario, dia: string, d: Partial<DatosSueldo>) => sueldoDe(periodosHasta(c, 'a', dia), { sueldos: [], escritos: [], salidas: [], ...d });
/** «completo 500», «corto 500», «falta» o «sin», en el periodo que tiene cada día. */
const su = (c: Calendario, dias: string[], d: Partial<DatosSueldo>) =>
  dias.map((dia) => {
    const r = de(c, dia, d);
    return r.tipo === 'incompleto' ? `${r.porque} ${r.deCents}` : r.tipo === 'completo' ? `completo ${r.deCents}` : r.tipo;
  });
const Q1 = cal('2027-01-01', F(null, 'quincena'));

describe('la tarifa de un día', () => {
  const cents = (ts: Tarifa[], ...dias: string[]) => dias.map((d) => tarifaDe(ts, d)?.cents);

  it('a media quincena: el día de antes, el mismo y el siguiente', () => {
    const ts = [T(25000, '2027-01-01'), T(27000, '2027-01-09')];
    expect(cents(ts, '2026-12-31', '2027-01-01', '2027-01-08', '2027-01-09', '2027-01-10')).toEqual([undefined, 25000, 25000, 27000, 27000]);
    expect(cents([...ts].reverse(), '2027-01-08', '2027-01-09')).toEqual([25000, 27000]);
  });
  it('con el día de Cancún, no el de UTC', () => {
    const ts = [T(25000, '2027-01-01'), T(27000, '2027-01-09')];
    expect(cents(ts, studioDate(new Date('2027-01-09T04:59:00Z')), studioDate(new Date('2027-01-09T05:00:00Z')))).toEqual([25000, 27000]);
  });
  it('dos desde el mismo día: la última que se escribió', () => {
    const ts = [T(100, '2027-01-05'), T(200, '2027-01-05')];
    expect(cents(ts, '2027-01-05')).toEqual([200]);
    expect(cents([...ts].reverse(), '2027-01-05')).toEqual([200]);
  });
  it('«Sin tarifa desde…» no es lo mismo que $0, ni quita la que ya estaba para después', () => {
    expect(cents([T(25000, '2027-01-01'), T(0, '2027-01-10')], '2027-01-10')).toEqual([0]);
    const ts = [T(25000, '2027-01-01'), T(30000, '2027-02-01'), T(null, '2027-01-20')];
    expect(cents(ts, '2027-01-19', '2027-01-20', '2027-01-31', '2027-02-01')).toEqual([25000, null, null, 30000]);
  });
  it('la de días cerrados manda en los suyos y no sigue a los abiertos', () => {
    const cerrada = T(300, '2027-01-03', '2027-01-15');
    expect(cents([cerrada], '2027-01-02', '2027-01-03', '2027-01-15', '2027-01-16')).toEqual([undefined, 300, 300, undefined]);
    expect(tarifaDe([cerrada], '2027-01-16')).toBeNull();
    expect(cents([cerrada, T(null, '2027-01-01'), T(200, '2027-01-16')], '2027-01-02', '2027-01-15', '2027-01-16')).toEqual([null, 300, 200]);
    expect(cents([cerrada, T(400, '2027-01-10', '2027-01-15')], '2027-01-09', '2027-01-10')).toEqual([300, 400]);
  });
});

describe('el sueldo de un periodo', () => {
  const s0 = S('quincena', 500, null, '2027-01-01');

  it('sin ninguno escrito, o con uno que todavía no empieza', () => {
    expect(su(Q1, ['2027-01-05'], {})).toEqual(['sin']);
    expect(su(Q1, ['2027-01-15', '2027-01-16'], { sueldos: [S('quincena', 500, '2027-01-16', '2027-01-05')] })).toEqual(['sin', 'completo 500']);
  });
  it('el primero de todos: completo aunque se escriba tarde, y si es corto se pide', () => {
    expect(su(Q1, ['2027-01-05'], { sueldos: [S('quincena', 500, null, '2027-01-14')] })).toEqual(['completo 500']);
    expect(su(cal('2027-01-06', F(null, 'quincena')), ['2027-01-06', '2027-01-16'], { sueldos: [s0] })).toEqual(['corto 500', 'completo 500']);
  });
  it('puesto con el periodo ya empezado: el primer día cuenta completo, desde el segundo se pide', () => {
    const en = (dia: string) => su(Q1, ['2027-01-16', '2027-02-01'], { sueldos: [S('quincena', 500, '2027-01-16', dia)] });
    expect(en('2027-01-10')).toEqual(['completo 500', 'completo 500']);
    expect(en('2027-01-16')).toEqual(['completo 500', 'completo 500']);
    expect(en('2027-01-17')).toEqual(['empezo_tarde 500', 'completo 500']);
    // Corregir la cantidad después no lo hace incompleto, ni completo si ya iba tarde.
    const a = S('quincena', 500, '2027-01-16', '2027-01-10');
    expect(su(Q1, ['2027-01-16'], { sueldos: [a, S('quincena', 550, '2027-01-16', '2027-01-20')] })).toEqual(['completo 550']);
    const b = S('quincena', 500, '2027-01-16', '2027-01-18');
    expect(su(Q1, ['2027-01-16'], { sueldos: [b, S('quincena', 550, '2027-01-16', '2027-01-20')] })).toEqual(['empezo_tarde 550']);
  });
  it('uno ya anulado con «Sin sueldo» no cuenta: puesto tarde después, se pide', () => {
    const sin = (desde: string | null, dia: string) => S(null, null, desde, dia);
    const anulado = [s0, sin(null, '2027-01-02')];
    expect(su(Q1, ['2027-01-15', '2027-01-16'], { sueldos: [...anulado, S('quincena', 600, '2027-01-16', '2027-01-25')] })).toEqual(['sin', 'empezo_tarde 600']);
    const mismoDia = [S('quincena', 500, '2027-01-16', '2027-01-10'), sin('2027-01-16', '2027-01-12')];
    expect(su(Q1, ['2027-01-16'], { sueldos: [...mismoDia, S('quincena', 600, '2027-01-16', '2027-01-25')] })).toEqual(['empezo_tarde 600']);
  });
  it('uno anulado antes y el nuevo escrito a tiempo: completo', () => {
    const anulado = [s0, S(null, null, null, '2027-01-02')];
    expect(su(Q1, ['2027-01-15', '2027-01-16'], { sueldos: [...anulado, S('quincena', 600, '2027-01-16', '2027-01-10')] })).toEqual(['sin', 'completo 600']);
    // Y un aumento tardío sobre uno vivo que se escribió a tiempo tampoco pide.
    const vivo = [...anulado, S('quincena', 600, '2027-01-16', '2027-01-10')];
    expect(su(Q1, ['2027-01-16'], { sueldos: [...vivo, S('quincena', 700, '2027-01-16', '2027-01-25')] })).toEqual(['completo 700']);
  });
  it('un aumento a medio periodo no pide nada, y dos el mismo día: el último que se escribió', () => {
    const aumento = S('quincena', 600, '2027-01-16', '2027-01-20');
    expect(su(Q1, ['2027-01-15', '2027-01-16'], { sueldos: [s0, aumento] })).toEqual(['completo 500', 'completo 600']);
    const otro = S('quincena', 700, '2027-01-16', '2027-01-21');
    expect(su(Q1, ['2027-01-16'], { sueldos: [otro, aumento, s0] })).toEqual(['completo 700']);
  });
  it('«Sin sueldo desde…»: el que ya estaba para después sigue, y al volver se pide', () => {
    const ss = [s0, S('quincena', 800, '2027-02-01', '2027-01-05'), S(null, null, '2027-01-16', '2027-01-10')];
    expect(su(Q1, ['2027-01-15', '2027-01-31', '2027-02-01', '2027-02-16'], { sueldos: ss })).toEqual(['completo 500', 'sin', 'regreso 800', 'completo 800']);
    // Desde el primero de todos y vuelto a poner para el mismo día: vale lo último.
    expect(su(Q1, ['2027-01-01'], { sueldos: [s0, S(null, null, null, '2027-01-02')] })).toEqual(['sin']);
    expect(su(Q1, ['2027-01-01'], { sueldos: [s0, S(null, null, null, '2027-01-02'), S('quincena', 650, null, '2027-01-03')] })).toEqual(['completo 650']);
  });
});

describe('el sueldo al mover el inicio', () => {
  const ss = [S('quincena', 500, null, '2027-01-01'), S('quincena', 600, '2027-01-16', '2027-01-02')];

  it('el del primer periodo se mueve con él, para los dos lados', () => {
    expect(su(cal('2026-12-16', F(null, 'quincena')), ['2026-12-20', '2027-01-15', '2027-01-16'], { sueldos: ss })).toEqual(['completo 500', 'completo 500', 'completo 600']);
    expect(su(cal('2027-02-01', F(null, 'quincena')), ['2027-02-01'], { sueldos: [ss[0]] })).toEqual(['completo 500']);
  });
  it('más allá de un aumento ya escrito, vale el aumento', () => {
    expect(su(cal('2027-01-16', F(null, 'quincena')), ['2027-01-16'], { sueldos: ss })).toEqual(['completo 600']);
    expect(su(cal('2027-02-01', F(null, 'quincena')), ['2027-02-01'], { sueldos: ss })).toEqual(['completo 600']);
  });
  it('más allá de un cambio de frecuencia, solo cuenta el de la nueva', () => {
    const c = cal('2027-02-01', F(null, 'semana'), F(null, 'quincena', '2027-01-11'));
    const semana = S('semana', 300, null, '2027-01-04');
    expect(su(c, ['2027-02-01'], { sueldos: [semana] })).toEqual(['falta']);
    expect(su(c, ['2027-02-01'], { sueldos: [semana, S('quincena', 900, '2027-01-11', '2027-01-20')] })).toEqual(['completo 900']);
  });
});

describe('el sueldo al cambiar la frecuencia', () => {
  /** Semana hasta el 10; el 11 empieza la quincena, con un corto del 11 al 15. */
  const c = cal('2027-01-04', F(null, 'semana'), F(null, 'quincena', '2027-01-11'));
  /** Quincena hasta el 31 de enero; el lunes 1 de febrero empieza la semana, sin corto. */
  const aSemana = cal('2027-01-01', F(null, 'quincena'), F(null, 'semana', '2027-02-01'));
  const s0 = S('semana', 300, null, '2027-01-04');
  const nuevo = S('quincena', 900, '2027-01-11', '2027-01-20');

  it('el viejo no se convierte: falta el nuevo', () => {
    expect(su(c, ['2027-01-10', '2027-01-11', '2027-01-16'], { sueldos: [s0] })).toEqual(['completo 300', 'falta', 'falta']);
    // Un aumento de la de antes tampoco cuenta.
    expect(su(c, ['2027-01-11', '2027-02-01'], { sueldos: [s0, S('semana', 400, '2027-01-18', '2027-01-05')] })).toEqual(['falta', 'falta']);
  });
  it('escrito antes, durante o después vale desde el mismo día; solo el corto pide cuánto toca', () => {
    const q0 = S('quincena', 500, null, '2027-01-01');
    for (const dia of ['2027-01-08', '2027-01-11', '2027-01-13', '2027-01-20'])
      expect(su(c, ['2027-01-10', '2027-01-11', '2027-01-16'], { sueldos: [s0, S('quincena', 900, '2027-01-11', dia)] })).toEqual(['completo 300', 'corto 900', 'completo 900']);
    for (const dia of ['2027-01-28', '2027-02-01', '2027-02-03', '2027-02-10'])
      expect(su(aSemana, ['2027-01-31', '2027-02-01', '2027-02-08'], { sueldos: [q0, S('semana', 250, '2027-02-01', dia)] })).toEqual(['completo 500', 'completo 250', 'completo 250']);
  });
  it('un aumento de la otra frecuencia no lo tapa, aunque empiece el mismo día o después', () => {
    const otros = [S('semana', 400, '2027-01-11', '2027-01-21'), S('semana', 450, '2027-01-18', '2027-01-22')];
    expect(su(c, ['2027-01-16', '2027-02-01'], { sueldos: [s0, nuevo, ...otros] })).toEqual(['completo 900', 'completo 900']);
  });
  it('volver a una que ya tuvo pide el sueldo otra vez', () => {
    const v = cal('2027-01-04', F(null, 'semana'), F(null, 'quincena', '2027-01-11'), F(null, 'semana', '2027-02-01'));
    expect(su(v, ['2027-02-01'], { sueldos: [s0, nuevo] })).toEqual(['falta']);
    expect(su(v, ['2027-02-01'], { sueldos: [s0, nuevo, S('semana', 350, '2027-02-01', '2027-02-03')] })).toEqual(['completo 350']);
  });
  it('«Sin sueldo» vale para las dos: después del cambio sigue sin', () => {
    expect(su(c, ['2027-01-11', '2027-01-16'], { sueldos: [s0, S(null, null, '2027-01-11', '2027-01-08')] })).toEqual(['sin', 'sin']);
    const tarde = cal('2027-01-04', F(null, 'semana'), F(null, 'quincena', '2027-01-18'));
    const ss = [s0, S(null, null, '2027-01-11', '2027-01-08')];
    expect(su(tarde, ['2027-01-10', '2027-01-11', '2027-01-18'], { sueldos: ss })).toEqual(['completo 300', 'sin', 'sin']);
    // Si vuelve a tener, ahora de la nueva: el corto se pide por corto, y uno completo, por volver.
    expect(su(tarde, ['2027-01-18'], { sueldos: [...ss, S('quincena', 900, '2027-01-18', '2027-01-15')] })).toEqual(['corto 900']);
    expect(su(tarde, ['2027-01-18', '2027-02-01', '2027-02-16'], { sueldos: [...ss, S('quincena', 900, '2027-02-01', '2027-01-15')] })).toEqual(['sin', 'regreso 900', 'completo 900']);
  });
  it('quien nunca tuvo no lo debe, y si se le pone tarde en la frecuencia nueva, se pide', () => {
    expect(su(aSemana, ['2027-02-01'], {})).toEqual(['sin']);
    expect(su(aSemana, ['2027-02-01'], { sueldos: [S('semana', 250, '2027-02-01', '2027-02-02')] })).toEqual(['empezo_tarde 250']);
  });
  it('quitado el cambio, vuelve el de antes, con su aumento o su «Sin sueldo»', () => {
    const sinCambio = cal('2027-01-04', F(null, 'semana'));
    expect(su(sinCambio, ['2027-01-11'], { sueldos: [s0] })).toEqual(['completo 300']);
    expect(su(sinCambio, ['2027-01-11', '2027-01-18'], { sueldos: [s0, S('semana', 400, '2027-01-18', '2027-01-05')] })).toEqual(['completo 300', 'completo 400']);
    expect(su(sinCambio, ['2027-01-11'], { sueldos: [s0, S(null, null, '2027-01-11', '2027-01-08')] })).toEqual(['sin']);
  });
  it('con una excepción cuenta la de la coach, y si la de todas se le empareja no se corta', () => {
    const propia = cal('2027-01-01', F(null, 'semana'), F('a', 'quincena'), F(null, 'quincena', '2027-02-01'));
    expect(su(propia, ['2027-01-16', '2027-02-01'], { sueldos: [S('quincena', 500, null, '2027-01-01')] })).toEqual(['completo 500', 'completo 500']);
    const ajena = cal('2027-01-01', F(null, 'quincena'), F('b', 'semana', '2027-01-16'));
    expect(su(ajena, ['2027-01-16'], { sueldos: [S('quincena', 500, null, '2027-01-01')] })).toEqual(['completo 500']);
  });
});

describe('el sueldo de quien sale y vuelve', () => {
  const s0 = S('quincena', 500, null, '2027-01-01');
  const dias = ['2027-01-15', '2027-01-31', '2027-02-15', '2027-02-28', '2027-03-15'];
  const con = (...salidas: Salida[]) => su(Q1, dias, { sueldos: [s0], salidas });

  it('se pide en el que sale, y desde el que sigue no lleva', () => {
    expect(con(sal('2027-01-20', null))).toEqual(['completo 500', 'salio 500', 'sin', 'sin', 'sin']);
    expect(con(sal('2027-01-16', null))).toEqual(['completo 500', 'salio 500', 'sin', 'sin', 'sin']);
    expect(con(sal('2027-01-31', null))).toEqual(['completo 500', 'salio 500', 'sin', 'sin', 'sin']);
  });
  it('el mismo día no cuenta; al día siguiente, sí', () => {
    expect(con(sal('2027-01-20', '2027-01-20'))).toEqual(Array(5).fill('completo 500'));
    expect(con(sal('2027-01-20', '2027-01-21'))).toEqual(['completo 500', 'salio 500', 'completo 500', 'completo 500', 'completo 500']);
    expect(con(sal('2027-01-20', '2027-01-20'), sal('2027-02-03', null))).toEqual(['completo 500', 'completo 500', 'salio 500', 'sin', 'sin']);
  });
  it('se pide también en el del regreso, si estuvo fuera al empezar o viene de uno sin sueldo', () => {
    expect(con(sal('2027-01-20', '2027-02-10'))).toEqual(['completo 500', 'salio 500', 'regreso 500', 'completo 500', 'completo 500']);
    expect(con(sal('2027-01-20', '2027-02-16'))).toEqual(['completo 500', 'salio 500', 'sin', 'regreso 500', 'completo 500']);
    expect(con(sal('2027-01-20', '2027-02-15'))).toEqual(['completo 500', 'salio 500', 'regreso 500', 'completo 500', 'completo 500']);
    expect(con(sal('2027-01-31', '2027-02-01'))).toEqual(['completo 500', 'salio 500', 'completo 500', 'completo 500', 'completo 500']);
    expect(con(sal('2027-01-31', '2027-02-02'))).toEqual(['completo 500', 'salio 500', 'regreso 500', 'completo 500', 'completo 500']);
  });
  it('salió antes del inicio, con su sueldo ya escrito, y vuelve el primer día de un periodo: también se pide', () => {
    expect(su(Q1, ['2027-01-15', '2027-01-16', '2027-02-01'], { sueldos: [s0], salidas: [sal('2026-12-20', '2027-01-16')] })).toEqual(['sin', 'regreso 500', 'completo 500']);
    expect(su(Q1, ['2027-01-31', '2027-02-01', '2027-02-16'], { sueldos: [s0], salidas: [sal('2026-12-20', '2027-02-01')] })).toEqual(['sin', 'regreso 500', 'completo 500']);
    // El sueldo empezaba en un periodo en que ya estaba fuera.
    const enero16 = S('quincena', 500, '2027-01-16', '2027-01-08');
    expect(su(Q1, ['2027-01-15', '2027-01-31', '2027-02-01', '2027-02-16'], { sueldos: [enero16], salidas: [sal('2027-01-10', '2027-02-01')] })).toEqual(['sin', 'sin', 'regreso 500', 'completo 500']);
  });
  it('quien nunca salió y tiene su primer sueldo desde el segundo periodo, escrito antes: completo', () => {
    expect(su(Q1, ['2027-01-15', '2027-01-16'], { sueldos: [S('quincena', 500, '2027-01-16', '2027-01-10')] })).toEqual(['sin', 'completo 500']);
  });
  it('sin sueldo no se pide nada', () => {
    expect(su(Q1, ['2027-01-31', '2027-02-15'], { salidas: [sal('2027-01-20', '2027-02-10')] })).toEqual(['sin', 'sin']);
  });
  it('sale, cambia la frecuencia y regresa: falta el nuevo y, ya escrito, se pide cuánto toca', () => {
    const c = cal('2027-01-01', F(null, 'quincena'), F(null, 'semana', '2027-02-01'));
    const salidas = [sal('2027-01-20', '2027-02-10')];
    expect(su(c, ['2027-01-31', '2027-02-01', '2027-02-08', '2027-02-15'], { sueldos: [s0], salidas })).toEqual(['salio 500', 'sin', 'falta', 'falta']);
    const n = S('semana', 300, '2027-02-08', '2027-02-11');
    expect(su(c, ['2027-02-01', '2027-02-08', '2027-02-15'], { sueldos: [s0, n], salidas })).toEqual(['sin', 'regreso 300', 'completo 300']);
  });
});

describe('lo escrito a mano para un periodo', () => {
  const s0 = S('quincena', 500, null, '2027-01-01');
  const corto = cal('2027-01-06', F(null, 'quincena'));
  const e: SueldoEscrito = { id: 'e', coachId: 'a', desde: '2027-01-06', hasta: '2027-01-15', cada: 'quincena', cents: 200, motivo: null, deCents: 500, fuera: '' };
  const completo: SueldoEscrito = { ...e, desde: '2027-01-16', hasta: '2027-01-31', motivo: 'Cubrió recepción' };

  it('el incompleto lo lleva sin motivo, y el completo, con él', () => {
    expect(de(corto, '2027-01-06', { sueldos: [s0], escritos: [completo, e] })).toEqual({ tipo: 'incompleto', porque: 'corto', deCents: 500, fuera: '', escrito: e, porConfirmar: null });
    expect(de(corto, '2027-01-16', { sueldos: [s0], escritos: [e, completo] })).toEqual({ tipo: 'completo', deCents: 500, fuera: '', escrito: completo, porConfirmar: null });
    const cero = { ...e, cents: 0 };
    expect(de(corto, '2027-01-06', { sueldos: [s0], escritos: [cero] })).toMatchObject({ escrito: cero });
  });
  /** Lo que vale y lo que está por confirmar. */
  const dos = (c: Calendario, dia: string, d: Partial<DatosSueldo>) => {
    const r = de(c, dia, d);
    return r.tipo === 'sin' || r.tipo === 'falta' ? r.tipo : [r.escrito?.cents ?? null, r.porConfirmar?.cents ?? null];
  };
  it('si pasó de completo a incompleto, o al revés, se confirma', () => {
    const [conMotivo, sinMotivo] = [{ ...e, motivo: 'x' }, { ...completo, motivo: null }];
    expect(de(corto, '2027-01-06', { sueldos: [s0], escritos: [conMotivo] })).toMatchObject({ tipo: 'incompleto', escrito: null, porConfirmar: conMotivo });
    expect(de(corto, '2027-01-16', { sueldos: [s0], escritos: [sinMotivo] })).toMatchObject({ tipo: 'completo', escrito: null, porConfirmar: sinMotivo });
    expect(de(corto, '2027-01-16', { sueldos: [s0], escritos: [completo], salidas: [sal('2027-01-20', null)] })).toMatchObject({ tipo: 'incompleto', porque: 'salio', escrito: null, porConfirmar: completo });
  });
  it('si cambió el sueldo, no vale y se confirma; si vuelve a ser el de antes, vale otra vez sola', () => {
    const [sube, vuelve] = [S('quincena', 600, null, '2027-01-08'), S('quincena', 500, null, '2027-01-09')];
    for (const [dia, x] of [['2027-01-06', e], ['2027-01-16', completo]] as const) {
      expect(dos(corto, dia, { sueldos: [s0, sube], escritos: [x] })).toEqual([null, 200]);
      expect(dos(corto, dia, { sueldos: [s0, sube, vuelve], escritos: [x] })).toEqual([200, null]);
      // Un aumento que empieza después, u otro sueldo con la misma cantidad, no la mueve.
      expect(dos(corto, dia, { sueldos: [s0, S('quincena', 900, '2027-02-01', '2027-01-08')], escritos: [x] })).toEqual([200, null]);
    }
    expect(de(corto, '2027-01-06', { sueldos: [s0, sube], escritos: [e] })).toMatchObject({ deCents: 600, porConfirmar: { deCents: 500 } });
  });
  it('si cambiaron los días fuera de ese periodo, se confirma; lo que pasa fuera de él no la mueve', () => {
    const con = (x: Partial<SueldoEscrito>, ...salidas: Salida[]) => dos(corto, '2027-01-06', { sueldos: [s0], escritos: [{ ...e, ...x }], salidas });
    const alFinal = { fuera: '2027-01-10..2027-01-15' };
    // Salió después de escribirla.
    expect(con({}, sal('2027-01-10', null))).toEqual([null, 200]);
    expect(con(alFinal, sal('2027-01-10', null))).toEqual([200, null]);
    // Volvió dentro del periodo; el primer día del que sigue, o después, ya no cambia sus días.
    expect(con(alFinal, sal('2027-01-10', '2027-01-15'))).toEqual([null, 200]);
    for (const volvio of ['2027-01-16', '2027-01-20', '2027-03-01']) expect(con(alFinal, sal('2027-01-10', volvio))).toEqual([200, null]);
    // El mismo día, ni antes ni después del periodo, no hubo días fuera en él.
    for (const s of [sal('2027-01-10', '2027-01-10'), sal('2026-12-20', '2027-01-02'), sal('2026-12-20', '2027-01-06'), sal('2027-01-16', null)]) expect(con({}, s)).toEqual([200, null]);
    // Otra salida más, en el mismo periodo.
    expect(con({ fuera: '2027-01-08..2027-01-08' }, sal('2027-01-08', '2027-01-09'), sal('2027-01-12', null))).toEqual([null, 200]);
  });
  it('lo escrito para un periodo que dejó de existir y vuelve: con la misma base vale, con otra se confirma', () => {
    const entera = cal('2027-01-01', F(null, 'quincena'));
    expect(dos(entera, '2027-01-06', { sueldos: [s0], escritos: [e] })).toEqual([null, null]);
    expect(dos(corto, '2027-01-06', { sueldos: [s0], escritos: [e] })).toEqual([200, null]);
    expect(dos(corto, '2027-01-06', { sueldos: [s0, S('quincena', 600, null, '2027-01-08')], escritos: [e] })).toEqual([null, 200]);
  });
  it('solo vale con las mismas fechas y la misma frecuencia', () => {
    for (const x of [{ desde: '2027-01-05' }, { hasta: '2027-01-14' }, { cada: 'semana' as const }])
      expect(de(corto, '2027-01-06', { sueldos: [s0], escritos: [{ ...e, ...x }] })).toMatchObject({ escrito: null, porConfirmar: null });
  });
  it('no vale solo: sin sueldo, o si falta el nuevo, no cuenta', () => {
    expect(de(corto, '2027-01-06', { escritos: [e] })).toEqual({ tipo: 'sin' });
    expect(de(corto, '2027-01-06', { sueldos: [S('semana', 300, null, '2027-01-01')], escritos: [e] })).toEqual({ tipo: 'falta' });
  });
});

describe('los días fuera de un periodo', () => {
  const [p] = periodosHasta(cal('2027-01-06', F(null, 'quincena')), 'a', '2027-01-06');
  it('del que salió a la víspera del que volvió, recortados al periodo', () => {
    const casos: [Salida[], string][] = [
      [[], ''],
      [[sal('2027-01-10', '2027-01-10')], ''],
      [[sal('2027-01-10', '2027-01-11')], '2027-01-10..2027-01-10'],
      [[sal('2027-01-10', '2027-01-15')], '2027-01-10..2027-01-14'],
      [[sal('2027-01-10', '2027-01-16')], '2027-01-10..2027-01-15'],
      [[sal('2027-01-10', null)], '2027-01-10..2027-01-15'],
      [[sal('2027-01-15', null)], '2027-01-15..2027-01-15'],
      [[sal('2027-01-16', null)], ''],
      [[sal('2026-12-20', '2027-01-08')], '2027-01-06..2027-01-07'],
      [[sal('2026-12-20', '2027-01-06')], ''],
      [[sal('2027-01-13', null), sal('2027-01-07', '2027-01-09')], '2027-01-07..2027-01-08,2027-01-13..2027-01-15'],
      // Salir otra vez el día que volvió: los mismos días que una sola salida.
      [[sal('2027-01-07', '2027-01-09'), sal('2027-01-09', '2027-01-12')], '2027-01-07..2027-01-11'],
    ];
    for (const [salidas, dias] of casos) expect([salidas, diasFuera(salidas, p)]).toEqual([salidas, dias]);
  });
});

describe('«Sin sueldo» y después un sueldo de la otra frecuencia', () => {
  const s0 = S('quincena', 500, null, '2027-01-01');
  const no = (desde: string | null) => S(null, null, desde, '2027-01-02');
  const semana = (desde: string | null) => S('semana', 300, desde, '2027-01-03');

  it('empieza dentro del periodo, también el último día: falta. Desde el día siguiente, todavía no', () => {
    const en = (desde: string) => su(Q1, ['2027-01-15', '2027-01-31', '2027-02-15'], { sueldos: [s0, no('2027-01-16'), semana(desde)] });
    expect(en('2027-01-18')).toEqual(['completo 500', 'falta', 'falta']);
    expect(en('2027-01-31')).toEqual(['completo 500', 'falta', 'falta']);
    expect(en('2027-02-01')).toEqual(['completo 500', 'sin', 'falta']);
    expect(en('2027-02-02')).toEqual(['completo 500', 'sin', 'falta']);
  });
  it('el mismo día, manda lo último que se escribió; uno de antes de «Sin sueldo» no cuenta', () => {
    expect(su(Q1, ['2027-01-16'], { sueldos: [no('2027-01-16'), semana('2027-01-16')] })).toEqual(['falta']);
    expect(su(Q1, ['2027-01-16'], { sueldos: [semana('2027-01-16'), no('2027-01-16')] })).toEqual(['sin']);
    expect(su(Q1, ['2027-01-01'], { sueldos: [no(null), semana(null)] })).toEqual(['falta']);
    expect(su(Q1, ['2027-01-01'], { sueldos: [semana(null), no(null)] })).toEqual(['sin']);
    expect(su(Q1, ['2027-01-16', '2027-02-01'], { sueldos: [semana('2027-01-11'), no('2027-01-16')] })).toEqual(['sin', 'sin']);
  });
  it('hasta que se escriba el de la frecuencia nueva u otro «Sin sueldo» posterior', () => {
    const ss = [s0, no('2027-01-16'), semana('2027-01-18')];
    expect(su(Q1, ['2027-01-31', '2027-02-15', '2027-02-28'], { sueldos: [...ss, no('2027-02-16')] })).toEqual(['falta', 'falta', 'sin']);
    expect(su(Q1, ['2027-01-31', '2027-02-15'], { sueldos: [...ss, S('quincena', 700, '2027-01-16', '2027-01-10')] })).toEqual(['completo 700', 'completo 700']);
  });
  it('también si el «Sin sueldo» empieza a medio periodo, antes del otro', () => {
    const en = (...sueldos: Sueldo[]) => su(Q1, ['2027-01-15', '2027-01-31'], { sueldos });
    expect(en(no('2027-01-04'), semana('2027-01-11'))).toEqual(['falta', 'falta']);
    expect(en(no('2027-01-04'), semana('2027-01-04'))).toEqual(['falta', 'falta']);
    expect(en(no('2027-01-04'), semana('2027-01-15'))).toEqual(['falta', 'falta']);
    expect(en(no('2027-01-04'), semana('2027-01-16'))).toEqual(['sin', 'falta']);
    // Al revés, el mismo día: ese sueldo nunca valió. Otro día sí valió, y se dice aunque después siga «Sin sueldo».
    expect(en(semana('2027-01-04'), no('2027-01-04'))).toEqual(['sin', 'sin']);
    expect(en(semana('2027-01-04'), no('2027-01-11'))).toEqual(['falta', 'sin']);
    // Con el suyo desde el primer día, el corte de en medio vale desde el periodo que sigue.
    expect(en(s0, no('2027-01-04'), semana('2027-01-11'))).toEqual(['completo 500', 'falta']);
  });
  it('de su misma frecuencia, o sin que haya tenido nada: también falta, con el sueldo que lo causa', () => {
    const suya = S('quincena', 800, '2027-01-11', '2027-01-03');
    const nunca = semana('2027-01-11');
    for (const [sueldos, x] of [[[no('2027-01-04'), suya], suya], [[no(null), suya], suya], [[suya], suya], [[nunca], nunca]] as const) {
      expect(de(Q1, '2027-01-15', { sueldos })).toEqual({ tipo: 'falta', sueldo: x });
      expect(su(Q1, ['2027-01-15'], { sueldos, salidas: [sal('2026-12-20', '2027-01-16')] })).toEqual(['sin']);
    }
    // El último día sí; el siguiente, todavía no. Un «Sin sueldo» de después del periodo no cuenta.
    const en = (dia: string, ...mas: Sueldo[]) => su(Q1, ['2027-01-15'], { sueldos: [S('quincena', 800, dia, '2027-01-03'), ...mas] });
    expect([en('2027-01-15'), en('2027-01-16'), en('2027-01-11', no('2027-01-16'))]).toEqual([['falta'], ['sin'], ['falta']]);
  });
  it('uno que empieza a medio periodo frena haya o no «Sin sueldo» después, si nada lo anula ese mismo día (§16.43)', () => {
    const antes = { nunca: [], 'venía de «Sin sueldo»': [no(null)] };
    for (const [cual, a] of Object.entries(antes)) for (const cada of ['semana', 'quincena'] as const) {
      // `cents` del que lo causa, o «sin». El orden en que se escriben es el de la lista.
      const en = (...mas: [number | null, string][]) => {
        const r = de(Q1, '2027-01-15', { sueldos: [...a, ...mas.map(([cents, desde]) => S(cents === null ? null : cada, cents, desde, '2027-01-03'))] });
        return [cual, cada, r.tipo === 'falta' ? r.sueldo?.cents : r.tipo];
      };
      const sale = (x: unknown) => [cual, cada, x];
      expect(en([700, '2027-01-04'], [null, '2027-01-11'])).toEqual(sale(700));
      expect(en([700, '2027-01-04'], [null, '2027-01-04'])).toEqual(sale('sin'));
      expect(en([null, '2027-01-04'], [700, '2027-01-04'])).toEqual(sale(700));
      // Lo último de cada día, y de varios días, el último que valió.
      expect(en([600, '2027-01-04'], [null, '2027-01-04'], [700, '2027-01-04'], [null, '2027-01-08'], [800, '2027-01-12'], [null, '2027-01-12'])).toEqual(sale(700));
    }
  });
  it('el periodo que sigue a uno que falta: lo decide cómo se resolvió, no el «falta»', () => {
    const suya = S('quincena', 800, '2027-01-11', '2027-01-03');
    const en = (...sueldos: Sueldo[]) => su(Q1, ['2027-01-15', '2027-01-31'], { sueldos });
    expect(en(suya)).toEqual(['falta', 'completo 800']);
    // Escrito el de la 1-15: en la 16-31 ya tenía uno, y va completo (§4.3, 2). Quitado: no lleva en ninguna.
    expect(en(suya, S('quincena', 700, null, '2027-01-12'))).toEqual(['completo 700', 'completo 800']);
    expect(en()).toEqual(['sin', 'sin']);
    // En el segundo periodo: escrito tarde se pide cuánto toca ahí, y el que sigue va completo.
    const tarde = S('quincena', 800, '2027-01-18', '2027-01-05');
    const dos = (...sueldos: Sueldo[]) => su(Q1, ['2027-01-15', '2027-01-31', '2027-02-15'], { sueldos });
    expect(dos(tarde)).toEqual(['sin', 'falta', 'completo 800']);
    expect(dos(tarde, S('quincena', 700, '2027-01-16', '2027-01-20'))).toEqual(['sin', 'empezo_tarde 700', 'completo 800']);
    // Tuvo, dejó de tener y vuelve: se pide en el del regreso (§4.3, 4), y el que sigue va completo.
    const antes = [S('quincena', 500, null, '2026-12-10'), no('2027-01-01')];
    const q = cal('2026-12-16', F(null, 'quincena'));
    expect(su(q, ['2026-12-31', '2027-01-15', '2027-01-31', '2027-02-15'], { sueldos: [...antes, tarde, S('quincena', 700, '2027-01-16', '2027-01-10')] })).toEqual(['completo 500', 'sin', 'regreso 700', 'completo 800']);
  });
  it('fuera toda la 1-15, con un sueldo que empezaba a medio periodo, y de vuelta el 16: se pide cuánto, igual que si empezara el 1', () => {
    const salidas = [sal('2026-12-20', '2027-01-16')];
    const en = (dia: string | null) => su(Q1, ['2027-01-15', '2027-01-31'], { sueldos: [S('quincena', 800, dia, '2027-01-03')], salidas });
    expect([en('2027-01-11'), en(null)]).toEqual([['sin', 'regreso 800'], ['sin', 'regreso 800']]);
  });
  it('también si el «Sin sueldo» es de antes de que empezara esa frecuencia', () => {
    // Semana hasta el 17; el 18 empieza la quincena, con un corto del 18 al 31.
    const c = cal('2027-01-04', F(null, 'semana'), F(null, 'quincena', '2027-01-18'));
    const ss = [S('semana', 300, null, '2027-01-04'), no('2027-01-11')];
    expect(su(c, ['2027-01-11', '2027-01-18', '2027-02-01'], { sueldos: ss })).toEqual(['sin', 'sin', 'sin']);
    expect(su(c, ['2027-01-11', '2027-01-18', '2027-02-01'], { sueldos: [...ss, semana('2027-01-25')] })).toEqual(['sin', 'falta', 'falta']);
  });
  it('fuera del equipo todo el periodo no lleva sueldo, y uno que empieza después del último día no frena', () => {
    const ss = [s0, no('2027-01-16'), semana('2027-01-18')];
    expect(su(Q1, ['2027-01-31', '2027-02-01'], { sueldos: [s0, no('2027-01-16'), S('quincena', 800, '2027-01-18', '2027-01-05')] })).toEqual(['falta', 'completo 800']);
    expect(su(Q1, ['2027-01-31', '2027-02-15', '2027-02-28'], { sueldos: ss, salidas: [sal('2027-01-10', '2027-02-10')] })).toEqual(['sin', 'falta', 'falta']);
    expect(su(Q1, ['2027-01-31', '2027-02-01'], { sueldos: [s0, no('2027-01-16'), S('quincena', 800, '2027-02-01', '2027-01-05')] })).toEqual(['sin', 'regreso 800']);
  });
});
