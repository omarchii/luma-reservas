import { describe, expect, it } from 'vitest';
import { calcularClase, calcularCoach, type DatosCoach } from '@/lib/nomina/calcular';
import { periodosHasta } from '@/lib/nomina/periodos';
import { ejemploDeRegla } from '@/lib/nomina/reglas';
import type { Ajustes, Calendario, ClaseN, CuentaCoach, Decision, Frecuencia, PeriodoN, Regla, Renglon, Sueldo, SueldoEscrito, Tarifa } from '@/lib/nomina/tipos';

let o = 0;
const F = (coachId: string | null, cada: Frecuencia['cada'], desde: string | null = null): Frecuencia => ({ id: `f${++o}`, orden: o, coachId, cada, desde });
const S = (cada: Sueldo['cada'], cents: number | null, desde: string | null, dia: string): Sueldo => ({ id: `s${++o}`, orden: o, coachId: 'a', cada, cents, desde, dia });
const T = (cents: number | null, desde: string): Tarifa => ({ id: `t${++o}`, orden: o, coachId: 'a', cents, desde, hasta: null });
const R = (condicion: Regla['condicion'], cents: number, x: Partial<Regla> = {}): Regla => ({ id: `r${++o}`, orden: o, condicion, n: null, por: null, dias: [], horas: [], cents, coachIds: [], desde: '2027-01-01', hasta: null, ...x });
const C = (dia: string, hora: string, x: Partial<ClaseN> = {}): ClaseN => ({ id: `${dia} ${hora}`, dia, hora, coachId: 'a', titularId: 'a', estado: 'dada', vinieron: 3, faltaron: 0, sinMarcar: 0, lugares: 5, aproximado: false, decision: null, noSuplencia: false, ...x });
const W = (coachId: string, desde: string, hasta: string, cents: number, motivo: string | null, x: Partial<SueldoEscrito> = {}): SueldoEscrito => ({ id: `w${++o}`, coachId, desde, hasta, cada: 'quincena', cents, motivo, deCents: 300000, fuera: '', ...x });
const cal = (inicio: string, ...frecuencias: Frecuencia[]): Calendario => ({ inicio, frecuencias });
const Q = cal('2027-01-01', F(null, 'quincena'));
/** Del 1 al 15 de enero de 2027. */
const ps = periodosHasta(Q, 'a', '2027-01-15');
const nombres = new Map([['a', 'Cami'], ['r', 'Renata']]);
const deEntrada: Ajustes = { contarFaltas: false, pagarVacias: true };
const LADOS: Ajustes[] = [true, false].flatMap((contarFaltas) => [true, false].map((pagarVacias) => ({ contarFaltas, pagarVacias })));
const datos = (x: Partial<DatosCoach> = {}): DatosCoach => ({ coachId: 'a', nombre: 'Cami', tarifas: [], sueldos: [], escritos: [], salidas: [], clases: [], reglas: [], ajustes: deEntrada, bonos: [], deCerrados: [], ...x });
const cuenta = (x: Partial<DatosCoach>, p: readonly PeriodoN[] = ps) => calcularCoach(p, datos(x), nombres);
const si: Decision = { id: 'si', pagar: true, motivo: 'Avisó tarde el estudio', por: 'Gerencia' };
const no: Decision = { id: 'no', pagar: false, motivo: 'No se presentó', por: 'Gerencia' };
/** Los renglones suman el total, y las cinco partes también. */
const cuadra = (c: CuentaCoach) => {
  expect(c.renglones.reduce((n, r) => n + r.cents, 0)).toBe(c.totalCents);
  expect(c.sueldoCents + c.clasesCents + c.reglasCents + c.bonosCents + c.ajustesCents).toBe(c.totalCents);
  return c;
};

const EJ = datos({
  tarifas: [T(25000, '2027-01-01'), T(27000, '2027-01-09')],
  reglas: [R('vinieron', 5000, { n: 4 }), R('vinieron', 8000, { n: 5 }), R('dia_hora', 4000, { dias: [5] }), R('cubrio', 6000), R('n_clases', 20000, { n: 4, por: 'quincena' })],
  clases: [
    C('2027-01-05', '08:00', { vinieron: 4 }), C('2027-01-09', '08:00', { vinieron: 5 }), C('2027-01-12', '09:00', { estado: 'vacia', vinieron: 0 }),
    C('2027-01-12', '10:00', { estado: 'cancelada', vinieron: 0 }), C('2027-01-13', '18:00', { titularId: 'r' }),
  ],
  bonos: [{ id: 'b', dia: '2027-01-14', cents: 10000, motivo: 'porque sí' }],
});

describe('el ejemplo de la spec §5.5', () => {
  it('centavo por centavo: $1,590', () => {
    const c = cuadra(calcularCoach(ps, EJ, nombres));
    expect(c.renglones.map((r) => [r.clave, r.cents])).toEqual([
      ['clase:2027-01-05 08:00', 30000], ['clase:2027-01-09 08:00', 39000], ['clase:2027-01-12 09:00', 27000], ['clase:2027-01-12 10:00', 0],
      ['clase:2027-01-13 18:00', 33000], ['n_clases', 20000], ['bono:b', 10000],
    ]);
    const clases = c.renglones.flatMap((r) => (r.tipo === 'clase' ? [r] : []));
    expect(clases.map((r) => r.tarifaCents)).toEqual([25000, 27000, 27000, 27000, 27000]);
    expect(clases.map((r) => r.pagaTarifa)).toEqual([true, true, true, false, true]);
    expect(clases.map((r) => r.bonos.map((b) => b.cents))).toEqual([[5000], [8000, 4000], [], [], [6000]]);
    expect(clases.map((r) => r.cubrioA)).toEqual([null, null, null, null, 'Renata']);
    expect(c.renglones[5]).toMatchObject({ tipo: 'n_clases', van: 4 });
    expect(c).toMatchObject({ coachId: 'a', nombre: 'Cami', sueldoCents: 0, clasesCents: 106000, reglasCents: 43000, bonosCents: 10000, ajustesCents: 0, totalCents: 159000, clases: 4, suplencias: 1, frenos: [] });
  });
  it('con los dos ajustes en los dos lados', () => {
    // Sin pagar vacías se van los $270 del martes 12 y, con 3 clases, los $200 de la quincena.
    for (const ajustes of LADOS) expect(cuadra(calcularCoach(ps, { ...EJ, ajustes }, nombres))).toMatchObject(ajustes.pagarVacias ? { totalCents: 159000, clases: 4 } : { totalCents: 112000, clases: 3 });
  });
});

/** Las cinco partes a la vez: sueldo, tarifas, bonos por regla, a mano y ajustes. */
it('las cinco partes suman el total, y los renglones también', () => {
  const de: PeriodoN = { desde: '2026-12-16', hasta: '2026-12-31', cada: 'quincena', corto: false };
  const deCerrados: DatosCoach['deCerrados'] = [
    { tipo: 'correccion', clave: 'correccion:1', cents: -4500, de, motivo: 'Se pagó de más' },
    { tipo: 'diferencia', clave: 'diferencia:2', cents: 25050, de, causa: 'Una clase más', motivo: null },
    { tipo: 'no_pagada', clave: 'diferencia:3', cents: 0, de, causa: 'No vino nadie', motivo: 'No se presentó' },
  ];
  const c = cuadra(cuenta({ ...EJ, sueldos: [S('quincena', 300001, null, '2027-01-01')], deCerrados }));
  expect(c).toMatchObject({ sueldoCents: 300001, clasesCents: 106000, reglasCents: 43000, bonosCents: 10000, ajustesCents: 20550, totalCents: 479551, frenos: [] });
  expect(c.renglones.map((r) => r.tipo)).toEqual(['sueldo', 'clase', 'clase', 'clase', 'clase', 'clase', 'n_clases', 'bono', 'correccion', 'diferencia', 'no_pagada']);
  expect(new Set(c.renglones.map((r) => r.clave)).size).toBe(11);
});

/**
 * La tabla de §4.4, con las cantidades hechas a mano. Sábado 9 a las 8:00, de Renata, 5 lugares, tarifa de $250.
 * Reglas: vino 1 o más, $1; por cada alumna desde la 1.ª, $2; se llenó, $10; sábado, $40; cubrió, $60; 1 clase o más, $200.
 */
describe('qué se paga de cada clase (§4.4)', () => {
  const reglas = [R('vinieron', 100, { n: 1 }), R('por_alumna', 200, { n: 1 }), R('se_lleno', 1000), R('dia_hora', 4000, { dias: [5] }), R('cubrio', 6000), R('n_clases', 20000, { n: 1, por: 'quincena' })];
  const vacia = { estado: 'vacia', vinieron: 0 } as const;
  const cancelada = { estado: 'cancelada', vinieron: 0 } as const;
  type Fila = [string, Partial<ClaseN>, boolean, { tarifa: number; bonos: number; periodo: number }];
  const TABLA: Fila[] = [
    // $1 + $2 + $40 + $60
    ['dada, vino una', { vinieron: 1 }, true, { tarifa: 25000, bonos: 10300, periodo: 20000 }],
    // $1 + 5 × $2 + $10 + $40 + $60
    ['dada, vinieron cinco', { vinieron: 5 }, true, { tarifa: 25000, bonos: 12100, periodo: 20000 }],
    // $40 + $60
    ['no vino nadie y se paga', vacia, true, { tarifa: 25000, bonos: 10000, periodo: 20000 }],
    ['no vino nadie y no se paga', vacia, false, { tarifa: 0, bonos: 0, periodo: 0 }],
    ['cancelada por el estudio', cancelada, true, { tarifa: 0, bonos: 0, periodo: 0 }],
    ['cancelada, y Gerencia decide pagarla', { ...cancelada, decision: si }, true, { tarifa: 25000, bonos: 0, periodo: 0 }],
    ['no vino nadie, y Gerencia decide no pagarla', { ...vacia, decision: no }, true, { tarifa: 0, bonos: 0, periodo: 0 }],
    ['no vino nadie, y Gerencia decide pagarla', { ...vacia, decision: si }, false, { tarifa: 25000, bonos: 10000, periodo: 20000 }],
    ['antes de que termine', { estado: 'por_dar', vinieron: 5 }, true, { tarifa: 0, bonos: 0, periodo: 0 }],
  ];
  it.each(TABLA)('%s', (_, x, pagarVacias, da) => {
    const base = { reglas, ajustes: { contarFaltas: false, pagarVacias }, clases: [C('2027-01-09', '08:00', { titularId: 'r', ...x })] };
    const esperado = { reglasCents: da.bonos + da.periodo, clases: da.periodo ? 1 : 0, suplencias: da.periodo ? 1 : 0, frenos: [] };
    const c = cuadra(cuenta({ ...base, tarifas: [T(25000, '2027-01-01')] }));
    expect(c).toMatchObject({ ...esperado, clasesCents: da.tarifa, totalCents: da.tarifa + da.bonos + da.periodo });
    expect(c.renglones[0]).toMatchObject({ tipo: 'clase', cents: da.tarifa + da.bonos, tarifaCents: 25000, sinTarifa: false });
    // Con sueldo de $3,000 y sin tarifa: la misma lista sin monto, con los mismos bonos.
    const s = cuadra(cuenta({ ...base, sueldos: [S('quincena', 300000, null, '2027-01-01')] }));
    expect(s).toMatchObject({ ...esperado, sueldoCents: 300000, clasesCents: 0, totalCents: 300000 + da.bonos + da.periodo });
    expect(s.renglones[1]).toMatchObject({ tipo: 'clase', cents: da.bonos, tarifaCents: null, sinTarifa: false });
  });
});

const una = (x: Partial<ClaseN>, d: Partial<Parameters<typeof calcularClase>[1]> = {}) => calcularClase(C('2027-01-09', '08:00', x), { tarifaCents: 25000, conSueldo: false, reglas: [], ajustes: deEntrada, nombreTitular: null, ...d });

describe('quién cuenta (3)', () => {
  const reglas = [R('vinieron', 5000, { n: 4 }), R('por_alumna', 1000, { n: 4 }), R('se_lleno', 700)];
  it('las que faltaron, solo con el ajuste; las sin marcar ya vienen entre las que vinieron', () => {
    const x = { vinieron: 3, sinMarcar: 1, faltaron: 2 };
    for (const pagarVacias of [true, false]) {
      expect(una(x, { reglas, ajustes: { contarFaltas: false, pagarVacias } })).toMatchObject({ cents: 25000, bonos: [] });
      // Cuentan 5: $50 + 2 × $10 + $7
      expect(una(x, { reglas, ajustes: { contarFaltas: true, pagarVacias } }).cents).toBe(25000 + 7700);
    }
  });
  it('en el límite, una falta es la que hace la diferencia', () => {
    const da = (vinieron: number, faltaron: number) => [false, true].map((contarFaltas) => una({ vinieron, faltaron }, { reglas: [reglas[0]], ajustes: { contarFaltas, pagarVacias: true } }).cents - 25000);
    expect([da(3, 0), da(3, 1), da(4, 0), da(2, 1)]).toEqual([[0, 0], [0, 5000], [5000, 5000], [0, 0]]);
  });
});

describe('clase vacía (4)', () => {
  const reglas = [R('vinieron', 1, { n: 1 }), R('por_alumna', 2, { n: 1 }), R('se_lleno', 4), R('dia_hora', 8, { horas: ['08:00'] }), R('cubrio', 16)];
  it('sin reservas o con todas faltando es lo mismo, con los ajustes en los dos lados', () => {
    for (const faltaron of [0, 5]) for (const ajustes of LADOS) {
      const r = una({ estado: 'vacia', vinieron: 0, faltaron, titularId: 'r' }, { reglas, ajustes });
      expect([r.cents, r.pagaTarifa, r.cuenta]).toEqual(ajustes.pagarVacias ? [25024, true, true] : [0, false, false]);
    }
  });
  it('la decisión manda sobre el ajuste, y sin ella vuelve a mandar el ajuste', () => {
    const da = (decision: Decision | null) => LADOS.map((ajustes) => una({ estado: 'vacia', vinieron: 0, decision }, { ajustes }).cents);
    expect(da(si)).toEqual([25000, 25000, 25000, 25000]);
    expect(da(no)).toEqual([0, 0, 0, 0]);
    expect(da(null)).toEqual([25000, 0, 25000, 0]);
  });
  it('si llegó alguien, una decisión que ya no vale no le quita nada', () => {
    expect(una({ vinieron: 1, decision: no })).toMatchObject({ cents: 25000, cuenta: true });
  });
});

describe('cancelada (5)', () => {
  const reglas = [R('dia_hora', 8, { horas: ['08:00'] }), R('cubrio', 16), R('vinieron', 1, { n: 1 })];
  it('en $0; pagada por decisión, solo la tarifa, sin contar; y sin la decisión, otra vez $0', () => {
    for (const ajustes of LADOS) {
      const da = (decision: Decision | null) => { const r = una({ estado: 'cancelada', vinieron: 0, faltaron: 3, titularId: 'r', decision }, { reglas, ajustes }); return [r.cents, r.pagaTarifa, r.cuenta, r.bonos.length]; };
      expect([da(null), da(si), da(no), da(null)]).toEqual([[0, false, false, 0], [25000, true, false, 0], [0, false, false, 0], [0, false, false, 0]]);
    }
  });
});

describe('con y sin tarifa', () => {
  const clases = [C('2027-01-12', '08:00')];
  it('una clase que vale $0 porque así se escribió no es «Sin tarifa»', () => {
    const c = cuenta({ clases, tarifas: [T(0, '2027-01-01')] });
    expect(c).toMatchObject({ totalCents: 0, clases: 1, frenos: [] });
    expect(c.renglones[0]).toMatchObject({ tarifaCents: 0, sinTarifa: false, pagaTarifa: true });
  });
  it('sin ninguno de los dos frena con cualquier clase, también cancelada, vacía o por dar; sin clases, no', () => {
    for (const estado of ['dada', 'vacia', 'cancelada', 'por_dar'] as const) {
      const c = cuenta({ clases: [C('2027-01-12', '08:00', { estado, vinieron: estado === 'dada' ? 3 : 0 }), C('2027-01-13', '08:00', { estado })] });
      expect(c.frenos).toEqual([{ tipo: 'sin_tarifa', coachId: 'a' }]);
      expect(c.renglones[0]).toMatchObject({ sinTarifa: true, tarifaCents: null, cents: 0 });
    }
    expect(cuenta({})).toMatchObject({ renglones: [], totalCents: 0, frenos: [] });
  });
  it('cada clase, con la tarifa de su día: frena la de antes de tenerla y la de «Sin tarifa desde…»', () => {
    const tarifas = [T(100, '2027-01-06'), T(null, '2027-01-08')];
    const c = cuenta({ tarifas, clases: ['05', '06', '07', '08'].map((d) => C(`2027-01-${d}`, '08:00')) });
    expect(c.renglones.map((r) => [r.cents, r.tipo === 'clase' && r.sinTarifa])).toEqual([[0, true], [100, false], [100, false], [0, true]]);
    expect(c.frenos).toEqual([{ tipo: 'sin_tarifa', coachId: 'a' }]);
  });
  it('mientras falte el sueldo de la frecuencia nueva, o cuánto toca, cuenta como que tiene sueldo', () => {
    const c = cal('2027-01-04', F(null, 'semana'), F(null, 'quincena', '2027-01-11'));
    const corto = periodosHasta(c, 'a', '2027-01-12');
    expect(corto.at(-1)).toEqual({ desde: '2027-01-11', hasta: '2027-01-15', cada: 'quincena', corto: true });
    const deSemana = S('semana', 300, null, '2027-01-04');
    const nuevo = S('quincena', 900, '2027-01-11', '2027-01-11');
    const da = (sueldos: Sueldo[], escritos: SueldoEscrito[] = []) => cuenta({ clases, sueldos, escritos }, corto);
    expect(da([])).toMatchObject({ frenos: [{ tipo: 'sin_tarifa', coachId: 'a' }] });
    const falta = da([deSemana]);
    expect(falta).toMatchObject({ totalCents: 0, frenos: [{ tipo: 'falta_sueldo', coachId: 'a' }] });
    expect(falta.renglones.map((r) => r.tipo)).toEqual(['clase']);
    const cuanto = da([deSemana, nuevo]);
    expect(cuanto).toMatchObject({ totalCents: 0, frenos: [{ tipo: 'falta_cuanto', coachId: 'a' }] });
    expect(cuanto.renglones[0]).toEqual({ tipo: 'sueldo', clave: 'sueldo', cents: 0, motivo: null, incompleto: true });
    expect(cuadra(da([deSemana, nuevo], [W('a', '2027-01-11', '2027-01-15', 450, null, { deCents: 900 })]))).toMatchObject({ sueldoCents: 450, totalCents: 450, frenos: [] });
    // Cuánto toca sí puede ser $0, y ya no frena
    expect(da([deSemana, nuevo], [W('a', '2027-01-11', '2027-01-15', 0, null, { deCents: 900 })])).toMatchObject({ totalCents: 0, frenos: [] });
  });
  it('en un periodo completo vale el sueldo, o lo escrito para ese periodo con su motivo', () => {
    const sueldos = [S('quincena', 300000, null, '2027-01-01')];
    expect(cuenta({ sueldos }).renglones).toEqual([{ tipo: 'sueldo', clave: 'sueldo', cents: 300000, motivo: null, incompleto: false }]);
    expect(cuenta({ sueldos, escritos: [W('a', '2027-01-01', '2027-01-15', 250000, 'Faltó dos días')] })).toMatchObject({ totalCents: 250000, renglones: [{ motivo: 'Faltó dos días', incompleto: false }], frenos: [] });
  });
  it('lo escrito sobre otro sueldo no se paga: va en $0, frena con lo viejo y lo de hoy, y sigue contando como que tiene sueldo', () => {
    const viejo = W('a', '2027-01-01', '2027-01-15', 400000, 'Faltó dos días', { deCents: 600000 });
    const c = cuadra(cuenta({ clases: [C('2027-01-05', '08:00')], sueldos: [S('quincena', 60000, null, '2027-01-01')], escritos: [viejo] }));
    expect(c).toMatchObject({ sueldoCents: 0, totalCents: 0, sueldoVisto: { deCents: 60000, fuera: '', incompleto: false, escrito: { id: viejo.id, cents: 400000, motivo: 'Faltó dos días' } } });
    expect(c.renglones[0]).toEqual({ tipo: 'sueldo', clave: 'sueldo', cents: 0, motivo: null, incompleto: false });
    expect(c.frenos).toEqual([{ tipo: 'falta_cuanto', coachId: 'a', porConfirmar: { escrito: viejo, ahora: { deCents: 60000, fuera: '' } } }]);
  });
  it('en uno incompleto, igual: con los días fuera de antes y los de hoy', () => {
    const viejo = W('a', '2027-01-01', '2027-01-15', 200000, null, { fuera: '2027-01-10..2027-01-15' });
    const da = (volvio: string | null) => cuenta({ sueldos: [S('quincena', 300000, null, '2027-01-01')], escritos: [viejo], salidas: [{ coachId: 'a', salio: '2027-01-10', volvio }] });
    expect(da(null)).toMatchObject({ totalCents: 200000, frenos: [] });
    expect(da('2027-01-12')).toMatchObject({ totalCents: 0, frenos: [{ tipo: 'falta_cuanto', porConfirmar: { escrito: viejo, ahora: { deCents: 300000, fuera: '2027-01-10..2027-01-11' } } }] });
  });
  it('lo que se ve de su sueldo: con lo escrito, sin nada escrito, y nada si no lleva o falta el nuevo', () => {
    const sueldos = [S('quincena', 300000, null, '2027-01-01')];
    const w = W('a', '2027-01-01', '2027-01-15', 250000, 'Faltó dos días');
    expect(cuenta({ sueldos, escritos: [w] }).sueldoVisto).toEqual({ deCents: 300000, fuera: '', incompleto: false, escrito: { id: w.id, cents: 250000, motivo: 'Faltó dos días' } });
    expect(cuenta({ sueldos }).sueldoVisto).toEqual({ deCents: 300000, fuera: '', incompleto: false, escrito: null });
    expect([cuenta({}).sueldoVisto, cuenta({ sueldos: [S('semana', 300, null, '2027-01-01')] }).sueldoVisto]).toEqual([null, null]);
  });
  it('«Falta su sueldo» trae el que lo causa; por un cambio de frecuencia no lo causa ninguno', () => {
    const [no, x] = [S(null, null, null, '2027-01-02'), S('semana', 150000, '2027-01-11', '2027-01-03')];
    expect(cuenta({ sueldos: [no, x] }).frenos).toEqual([{ tipo: 'falta_sueldo', coachId: 'a', sueldo: { id: x.id, cents: 150000, cada: 'semana', desde: '2027-01-11' } }]);
    // Con dos, el que valdría al final; al quitarlo, sale el otro.
    const y = S('semana', 160000, '2027-01-12', '2027-01-03');
    expect(cuenta({ sueldos: [no, y, x] }).frenos).toMatchObject([{ sueldo: { id: y.id } }]);
    expect(cuenta({ sueldos: [S('semana', 300, null, '2027-01-01')] }).frenos).toEqual([{ tipo: 'falta_sueldo', coachId: 'a' }]);
  });
});

describe('suplencia', () => {
  const reglas = [R('cubrio', 6000)];
  const da = (x: Partial<ClaseN>) => { const r = una(x, { reglas, nombreTitular: 'Renata' }); return [r.suplencia, r.cubrioA, r.cents]; };
  it('de otra; de ella; sin titular, como las de antes de la migración; y con la seña quitada', () => {
    expect([da({ titularId: 'r' }), da({}), da({ titularId: null }), da({ titularId: 'r', noSuplencia: true })]).toEqual([[true, 'Renata', 31000], [false, null, 25000], [false, null, 25000], [false, null, 25000]]);
  });
  it('en el resumen, solo las que cuentan', () => {
    const x = { titularId: 'r' };
    const clases = [C('2027-01-04', '08:00', x), C('2027-01-05', '08:00', { ...x, estado: 'vacia', vinieron: 0 }), C('2027-01-06', '08:00', { ...x, estado: 'cancelada', vinieron: 0, decision: si }), C('2027-01-07', '08:00', { ...x, noSuplencia: true })];
    const c = (pagarVacias: boolean) => cuadra(cuenta({ clases, reglas, tarifas: [T(25000, '2027-01-01')], ajustes: { contarFaltas: false, pagarVacias } }));
    expect(c(true)).toMatchObject({ clases: 3, suplencias: 2, totalCents: 112000 });
    expect(c(false)).toMatchObject({ clases: 2, suplencias: 1, totalCents: 81000 });
  });
});

describe('qué entra en el periodo', () => {
  it('solo sus clases y los bonos de esos días, por fecha y hora', () => {
    const clases = [C('2027-01-16', '08:00'), C('2027-01-15', '20:00'), C('2027-01-01', '09:00'), C('2027-01-01', '08:00'), C('2027-01-05', '08:00', { coachId: 'b' })];
    const bonos = ['2027-01-01', '2027-01-15', '2027-01-16'].map((dia, i) => ({ id: `${i}`, dia, cents: 10, motivo: 'x' }));
    const p2 = periodosHasta(Q, 'a', '2027-01-16');
    const claves = (p: PeriodoN[]) => cuenta({ clases, bonos, tarifas: [T(1, '2027-01-01')] }, p).renglones.map((r) => r.clave);
    expect(claves(ps)).toEqual(['clase:2027-01-01 08:00', 'clase:2027-01-01 09:00', 'clase:2027-01-15 20:00', 'bono:0', 'bono:1']);
    expect(claves(p2)).toEqual(['clase:2027-01-16 08:00', 'bono:2']);
  });
  it('una cancelada y otra a la misma hora salen siempre en el mismo orden', () => {
    const dos = [C('2027-01-05', '08:00', { id: 'y', estado: 'cancelada', vinieron: 0 }), C('2027-01-05', '08:00', { id: 'x' })];
    for (const clases of [dos, [...dos].reverse()]) expect(cuenta({ clases }).renglones.map((r) => r.clave)).toEqual(['clase:x', 'clase:y']);
  });
  it('no cambia lo que recibe', () => {
    const antes = structuredClone(EJ);
    calcularCoach(ps, EJ, nombres);
    expect(EJ).toEqual(antes);
  });
});

it('en contra frena y dice cuánto falta; en $0 justo, no', () => {
  const correccion = (cents: number): Extract<Renglon, { tipo: 'correccion' }> => ({ tipo: 'correccion', clave: 'correccion:1', cents, de: ps[0], motivo: 'x' });
  const da = (cents: number) => cuadra(cuenta({ clases: [C('2027-01-05', '08:00')], tarifas: [T(25000, '2027-01-01')], deCerrados: [correccion(cents)] }));
  expect(da(-25000)).toMatchObject({ totalCents: 0, frenos: [] });
  expect(da(-25001)).toMatchObject({ totalCents: -1, frenos: [{ tipo: 'en_contra', coachId: 'a', faltanCents: 1 }] });
});

describe('el ejemplo que se mueve da lo mismo que el pago (17)', () => {
  const reglas = [R('vinieron', 5000, { n: 1 }), R('vinieron', 8000, { n: 5 }), R('por_alumna', 300, { n: 2 }), R('se_lleno', 700), R('dia_hora', 4000, { dias: [5] }), R('cubrio', 6000), R('n_clases', 9, { n: 1, por: 'quincena', desde: null })];
  it('de 0 a los lugares, con los dos ajustes en los dos lados', () => {
    let vistas = 0;
    for (const ajustes of LADOS) for (const suplencia of [true, false]) for (const lugares of [0, 1, 5]) {
      const ej = ejemploDeRegla(reglas, ajustes, { coachId: 'a', dia: '2027-01-09', hora: '08:00', lugares, suplencia });
      expect(ej).toHaveLength(lugares + 1);
      const enElPago = (vinieron: number, faltaron: number) => una({ vinieron, faltaron, estado: vinieron ? 'dada' : 'vacia', lugares, titularId: suplencia ? 'r' : 'a' }, { reglas, ajustes }).bonos;
      for (const x of ej) {
        vistas++;
        expect(enElPago(x.vinieron, 0)).toEqual(x.ganan);
        // Con una falta más: si cuentan, es como si hubiera venido; si no, no mueve nada. Vacía sigue siendo vacía.
        if (x.vinieron < lugares) expect(enElPago(x.vinieron, 1)).toEqual(ej[x.vinieron && ajustes.contarFaltas ? x.vinieron + 1 : x.vinieron].ganan);
      }
    }
    expect(vistas).toBe(72);
  });
  it('un sábado con 5 en 5 lugares, a mano: $80 + 4 × $3 + $7 + $40 + $60', () => {
    expect(una({ vinieron: 5, titularId: 'r' }, { reglas }).cents - 25000).toBe(19900);
  });
});
