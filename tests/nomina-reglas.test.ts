import { describe, expect, it } from 'vitest';
import { bonoDePeriodo, bonosDeClase, ejemploDeRegla, type ClaseParaBonos } from '@/lib/nomina/reglas';
import type { PeriodoN, Regla } from '@/lib/nomina/tipos';

let o = 0;
const R = (condicion: Regla['condicion'], cents: number, x: Partial<Regla> = {}): Regla => ({ id: `r${++o}`, orden: o, condicion, n: null, por: null, dias: [], horas: [], cents, coachIds: [], desde: '2027-01-01', hasta: null, ...x });
/** Sábado 9 de enero de 2027, 8:00 AM, 5 lugares. */
const K = (cuentan: number, x: Partial<ClaseParaBonos> = {}): ClaseParaBonos => ({ coachId: 'a', dia: '2027-01-09', hora: '08:00', cuentan, lugares: 5, suplencia: false, vacia: false, ...x });
const suma = (rs: Regla[], c: ClaseParaBonos) => bonosDeClase(rs, c).ganan.reduce((n, b) => n + b.cents, 0);
const ids = (rs: Regla[], c: ClaseParaBonos) => {
  const b = bonosDeClase(rs, c);
  return { ganan: b.ganan.map((x) => x.reglaId), noSuman: b.noSuman.map((x) => x.reglaId) };
};

describe('cada condición, en su límite', () => {
  it('vinieron N o más: una vez por clase', () => {
    expect([3, 4, 5].map((n) => suma([R('vinieron', 5000, { n: 4 })], K(n)))).toEqual([0, 5000, 5000]);
  });
  it('por cada alumna desde la N: contando la N, desde la 4.ª con 5 son dos', () => {
    expect([3, 4, 5].map((n) => suma([R('por_alumna', 1000, { n: 4 })], K(n)))).toEqual([0, 1000, 2000]);
    expect([0, 1, 3].map((n) => suma([R('por_alumna', 1000, { n: 1 })], K(n)))).toEqual([0, 1000, 3000]);
  });
  it('la clase se llenó: con sus lugares, y sin lugares nunca', () => {
    expect([4, 5, 6].map((n) => suma([R('se_lleno', 7)], K(n)))).toEqual([0, 7, 7]);
    expect([0, 1].map((n) => suma([R('se_lleno', 7)], K(n, { lugares: 0 })))).toEqual([0, 0]);
    expect([0, 1].map((n) => suma([R('se_lleno', 7)], K(n, { lugares: 1 })))).toEqual([0, 7]);
  });
  it('cierto día u hora: solo días, solo horas, y con los dos cumple los dos', () => {
    const en = (r: Regla) => [K(1), K(1, { hora: '09:00' }), K(1, { dia: '2027-01-08' }), K(1, { dia: '2027-01-08', hora: '09:00' })].map((c) => suma([r], c));
    expect(en(R('dia_hora', 9, { dias: [5] }))).toEqual([9, 9, 0, 0]);
    expect(en(R('dia_hora', 9, { horas: ['08:00'] }))).toEqual([9, 0, 9, 0]);
    expect(en(R('dia_hora', 9, { dias: [5], horas: ['08:00'] }))).toEqual([9, 0, 0, 0]);
    expect(en(R('dia_hora', 9, { dias: [4, 5], horas: ['08:00', '09:00'] }))).toEqual([9, 9, 9, 9]);
    // 0 es lunes y 6 es domingo
    expect(['2027-01-04', '2027-01-10'].map((dia) => [0, 6].map((d) => suma([R('dia_hora', 9, { dias: [d] })], K(1, { dia }))))).toEqual([[9, 0], [0, 9]]);
  });
  it('cubrió a otra coach', () => {
    expect([true, false].map((suplencia) => suma([R('cubrio', 6)], K(1, { suplencia })))).toEqual([6, 0]);
  });
  it('dio N clases o más: nunca por clase', () => {
    const n1 = R('n_clases', 20000, { n: 1, por: 'quincena' });
    for (const desde of ['2027-01-01', null]) expect(bonosDeClase([{ ...n1, desde }], K(5))).toEqual({ ganan: [], noSuman: [] });
  });
});

describe('dos reglas a la vez', () => {
  const r4 = R('vinieron', 5000, { n: 4 });
  const r5 = R('vinieron', 8000, { n: 5 });
  it('de la misma condición gana la que más da, y dice cuál no se suma', () => {
    expect([3, 4, 5, 6].map((n) => suma([r4, r5], K(n)))).toEqual([0, 5000, 8000, 8000]);
    expect(bonosDeClase([r4, r5], K(5))).toEqual({
      ganan: [{ reglaId: r5.id, condicion: 'vinieron', cents: 8000 }],
      noSuman: [{ reglaId: r4.id, condicion: 'vinieron', cents: 5000 }],
    });
    // la que no se cumple no sale en ningún lado
    expect(ids([r4, r5], K(4))).toEqual({ ganan: [r4.id], noSuman: [] });
  });
  it('tres de la misma condición, en cualquier orden', () => {
    const r3 = R('vinieron', 9000, { n: 3 });
    for (const rs of [[r4, r5, r3], [r3, r5, r4], [r5, r3, r4]]) {
      expect(ids(rs, K(5))).toEqual({ ganan: [r3.id], noSuman: [r5.id, r4.id] });
      expect(suma(rs, K(5))).toBe(9000);
    }
  });
  it('cuenta lo que da en esa clase, no la cantidad de la regla', () => {
    const uno = R('por_alumna', 1000, { n: 1 });
    const cuatro = R('por_alumna', 2000, { n: 4 });
    expect([3, 4, 5].map((n) => ids([uno, cuatro], K(n)).ganan)).toEqual([[uno.id], [uno.id], [uno.id]]);
    expect([4, 5].map((n) => suma([uno, cuatro], K(n)))).toEqual([4000, 5000]);
  });
  it('en empate gana la más antigua, vengan como vengan', () => {
    const nueva = R('vinieron', 5000, { n: 1 });
    for (const rs of [[r4, nueva], [nueva, r4]]) expect(ids(rs, K(4))).toEqual({ ganan: [r4.id], noSuman: [nueva.id] });
  });
  it('de día u hora y de cubrió también gana una sola', () => {
    expect(suma([R('dia_hora', 4000, { dias: [5] }), R('dia_hora', 3000, { horas: ['08:00'] })], K(1))).toBe(4000);
    expect(suma([R('cubrio', 6000), R('cubrio', 7000)], K(1, { suplencia: true }))).toBe(7000);
  });
  it('las distintas se suman', () => {
    expect(suma([r4, R('se_lleno', 7), R('dia_hora', 4000, { dias: [5] })], K(5))).toBe(9007);
    const cinco = [R('vinieron', 1, { n: 1 }), R('por_alumna', 2, { n: 1 }), R('se_lleno', 100), R('dia_hora', 1000, { dias: [5] }), R('cubrio', 10000)];
    expect(suma(cinco, K(5, { suplencia: true }))).toBe(11111);
  });
});

describe('para quién y desde cuándo', () => {
  it('para todas, para una y para algunas', () => {
    const de = (coachIds: string[]) => ['a', 'b', 'c'].map((coachId) => suma([R('vinieron', 5, { n: 1, coachIds })], K(1, { coachId })));
    expect([de([]), de(['b']), de(['a', 'c'])]).toEqual([[5, 5, 5], [0, 5, 0], [5, 0, 5]]);
  });
  it('el día antes de empezar, ese día, el último y el siguiente', () => {
    const f = R('vinieron', 5, { n: 1, desde: '2027-01-05', hasta: '2027-01-08' });
    expect(['2027-01-04', '2027-01-05', '2027-01-08', '2027-01-09'].map((dia) => suma([f], K(1, { dia })))).toEqual([0, 5, 5, 0]);
  });
  it('primero se quitan las que no le tocan y luego se escoge', () => {
    const suya = R('vinieron', 5, { n: 1 });
    const ajenas = [R('vinieron', 90, { n: 1, coachIds: ['b'] }), R('vinieron', 90, { n: 1, desde: '2027-01-10' }), R('vinieron', 90, { n: 1, hasta: '2027-01-08' })];
    expect(ids([...ajenas, suya], K(1))).toEqual({ ganan: [suya.id], noSuman: [] });
  });
});

it('una clase vacía solo da «cubrió» y «día u hora», aunque las faltas cuenten', () => {
  const seis = [R('vinieron', 1, { n: 1 }), R('por_alumna', 2, { n: 1 }), R('se_lleno', 4), R('dia_hora', 8, { dias: [5] }), R('cubrio', 16), R('n_clases', 32, { n: 1, por: 'quincena' })];
  const c = K(5, { vacia: true, suplencia: true });
  expect(seis.map((r) => suma([r], c))).toEqual([0, 0, 0, 8, 16, 0]);
  expect(ids(seis, c)).toEqual({ ganan: [seis[3].id, seis[4].id], noSuman: [] });
});

describe('dio N clases o más', () => {
  const q: PeriodoN = { desde: '2027-01-16', hasta: '2027-01-31', cada: 'quincena', corto: false };
  const n4 = R('n_clases', 20000, { n: 4, por: 'quincena' });
  const da = (rs: Regla[], van: number, p = q, coachId = 'a') => bonoDePeriodo(rs, coachId, p, van)?.cents ?? 0;
  it('en su límite, y una vez por periodo', () => {
    expect([3, 4, 5, 8].map((van) => da([n4], van))).toEqual([0, 20000, 20000, 20000]);
    expect(bonoDePeriodo([n4], 'a', q, 4)).toEqual({ reglaId: n4.id, condicion: 'n_clases', cents: 20000 });
  });
  it('gana la que más da; en empate, la más antigua', () => {
    const n6 = R('n_clases', 30000, { n: 6, por: 'quincena' });
    const n5 = R('n_clases', 20000, { n: 5, por: 'quincena' });
    expect([5, 6].map((van) => bonoDePeriodo([n6, n5, n4], 'a', q, van)?.reglaId)).toEqual([n4.id, n6.id]);
  });
  it('solo a las coaches con ese periodo, y solo a las suyas', () => {
    expect(da([{ ...n4, por: 'semana' }], 9)).toBe(0);
    expect(['a', 'b'].map((k) => da([{ ...n4, coachIds: ['b'] }], 9, q, k))).toEqual([0, 20000]);
  });
  it('empieza con el periodo o antes, y no termina antes que él', () => {
    expect(['2027-01-01', '2027-01-16', '2027-01-17'].map((desde) => da([{ ...n4, desde }], 9))).toEqual([20000, 20000, 0]);
    expect(['2027-01-15', '2027-01-30', '2027-01-31', null].map((hasta) => da([{ ...n4, hasta }], 9))).toEqual([0, 0, 20000, 20000]);
  });
  it('sin fecha, desde el primer periodo', () => {
    expect(da([{ ...n4, desde: null }], 4)).toBe(20000);
    expect(da([{ ...n4, desde: null, hasta: '2027-01-15' }], 4)).toBe(0);
  });
  it('en un periodo corto vale igual, con las clases de esos días', () => {
    const corto: PeriodoN = { desde: '2027-01-16', hasta: '2027-01-17', cada: 'semana', corto: true };
    const s2 = R('n_clases', 700, { n: 2, por: 'semana', desde: '2027-01-16' });
    expect([1, 2, 3].map((van) => da([s2], van, corto))).toEqual([0, 700, 700]);
    expect(da([{ ...s2, hasta: '2027-01-17' }], 2, corto)).toBe(700);
    expect(da([n4], 9, corto)).toBe(0);
  });
  it('las reglas por clase no dan nada por periodo', () => {
    expect(bonoDePeriodo([R('vinieron', 5, { n: 1, por: 'quincena' })], 'a', q, 9)).toBeNull();
  });
});

describe('el ejemplo que se mueve', () => {
  const r4 = R('vinieron', 5000, { n: 4 });
  const r5 = R('vinieron', 8000, { n: 5 });
  const sab = R('dia_hora', 4000, { dias: [5] });
  const clase = { coachId: 'a', dia: '2027-01-09', hora: '08:00', lugares: 5, suplencia: false };
  const totales = (pagarVacias: boolean) => ejemploDeRegla([r4, r5, sab], { pagarVacias }, clase).map((x) => x.ganan.reduce((n, b) => n + b.cents, 0));
  it('de 0 a los lugares: un sábado con 5 alumnas, $120', () => {
    const ej = ejemploDeRegla([r4, r5, sab], { pagarVacias: true }, clase);
    expect(ej.map((x) => x.vinieron)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(totales(true)).toEqual([4000, 4000, 4000, 4000, 9000, 12000]);
    expect(ej[5].noSuman.map((x) => x.reglaId)).toEqual([r4.id]);
  });
  it('con «pagar vacías» apagado, en 0 no da nada', () => {
    expect(totales(false)).toEqual([0, 4000, 4000, 4000, 9000, 12000]);
    expect(ejemploDeRegla([sab], { pagarVacias: false }, clase)[0]).toEqual({ vinieron: 0, ganan: [], noSuman: [] });
  });
  it('sin lugares, solo el 0', () => {
    expect(ejemploDeRegla([sab], { pagarVacias: true }, { ...clase, lugares: 0 }).map((x) => [x.vinieron, x.ganan.length])).toEqual([[0, 1]]);
  });
});
