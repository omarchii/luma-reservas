import { describe, expect, it } from 'vitest';
import { addDays, weekdayOf } from '@/lib/booking/time';
import { antesDelTope, claveDe, diaCerrado, diaCercano, frecuenciaEn, naturalDe, periodoEn, periodosHasta, porDesde, primerAbierto } from '@/lib/nomina/periodos';
import type { Calendario, Frecuencia } from '@/lib/nomina/tipos';

let o = 0;
const F = (coachId: string | null, cada: Frecuencia['cada'], desde: string | null = null): Frecuencia => ({ id: `f${++o}`, orden: o, coachId, cada, desde });
const cal = (inicio: string, ...frecuencias: Frecuencia[]): Calendario => ({ inicio, frecuencias });
/** «01-11/01-15q*»: quincena corta del 11 al 15 de enero. */
const txt = (c: Calendario, k: string | null, dia: string) => periodosHasta(c, k, dia).map((p) => `${p.desde.slice(5)}/${p.hasta.slice(5)}${p.cada[0]}${p.corto ? '*' : ''}`);

describe('periodos naturales', () => {
  it('quincena en meses de 28, 29, 30 y 31 días', () => {
    expect(txt(cal('2027-02-01', F(null, 'quincena')), null, '2027-02-28')).toEqual(['02-01/02-15q', '02-16/02-28q']);
    expect(txt(cal('2028-02-16', F(null, 'quincena')), null, '2028-02-16')).toEqual(['02-16/02-29q']);
    expect(txt(cal('2027-04-16', F(null, 'quincena')), null, '2027-05-31')).toEqual(['04-16/04-30q', '05-01/05-15q', '05-16/05-31q']);
    expect(txt(cal('2026-12-16', F(null, 'quincena')), null, '2027-01-01')).toEqual(['12-16/12-31q', '01-01/01-15q']);
  });
  it('el 15 y el 16 caen en quincenas distintas', () => {
    expect(naturalDe('quincena', '2027-01-15')).toEqual({ desde: '2027-01-01', hasta: '2027-01-15' });
    expect(naturalDe('quincena', '2027-01-16')).toEqual({ desde: '2027-01-16', hasta: '2027-01-31' });
  });
  it('semana de lunes a domingo, también si cruza de mes o de año', () => {
    expect(txt(cal('2026-12-28', F(null, 'semana')), null, '2027-01-01')).toEqual(['12-28/01-03s']);
    expect(txt(cal('2027-03-29', F(null, 'semana')), null, '2027-04-05')).toEqual(['03-29/04-04s', '04-05/04-11s']);
    expect(naturalDe('semana', '2027-01-03')).toEqual({ desde: '2026-12-28', hasta: '2027-01-03' });
    expect(naturalDe('semana', '2027-01-04')).toEqual({ desde: '2027-01-04', hasta: '2027-01-10' });
  });
  it('si el inicio cae a medio periodo, el primero es corto', () => {
    expect(txt(cal('2027-01-10', F(null, 'quincena')), null, '2027-01-16')).toEqual(['01-10/01-15q*', '01-16/01-31q']);
    expect(txt(cal('2027-01-06', F(null, 'semana')), null, '2027-01-11')).toEqual(['01-06/01-10s*', '01-11/01-17s']);
  });
});

describe('cambios de frecuencia y excepciones', () => {
  it('de semana a quincena: corto del 11 al 15, ya de quincena', () => {
    expect(txt(cal('2027-01-04', F(null, 'semana'), F(null, 'quincena', '2027-01-11')), null, '2027-01-31')).toEqual(['01-04/01-10s', '01-11/01-15q*', '01-16/01-31q']);
  });
  it('de quincena a semana: corto hasta el domingo, ya de semana', () => {
    expect(txt(cal('2027-01-01', F(null, 'quincena'), F(null, 'semana', '2027-01-16')), null, '2027-01-24')).toEqual(['01-01/01-15q', '01-16/01-17s*', '01-18/01-24s']);
  });
  it('el que se corta al final también es corto, aunque empiece en su día', () => {
    expect(txt(cal('2027-01-01', F(null, 'quincena'), F(null, 'semana', '2027-01-11')), null, '2027-01-11')).toEqual(['01-01/01-10q*', '01-11/01-17s']);
  });
  it('un cambio en el último día del periodo lo corta un día antes', () => {
    expect(txt(cal('2027-01-01', F(null, 'quincena'), F(null, 'semana', '2027-01-15')), null, '2027-01-18')).toEqual(['01-01/01-14q*', '01-15/01-17s*', '01-18/01-24s']);
  });
  it('si el cambio cae en un inicio natural, no hay corto', () => {
    expect(txt(cal('2027-02-01', F(null, 'semana'), F(null, 'quincena', '2027-03-01')), null, '2027-03-16').slice(-3)).toEqual(['02-22/02-28s', '03-01/03-15q', '03-16/03-31q']);
  });
  it('una excepción empieza con corto y otra termina con corto; las demás siguen igual', () => {
    const c = cal('2027-01-01', F(null, 'quincena'), F('a', 'semana', '2027-01-16'), F('a', 'la_de_todas', '2027-01-25'));
    expect(txt(c, 'a', '2027-02-15')).toEqual(['01-01/01-15q', '01-16/01-17s*', '01-18/01-24s', '01-25/01-31q*', '02-01/02-15q']);
    for (const k of [null, 'b']) expect(txt(c, k, '2027-02-15')).toEqual(['01-01/01-15q', '01-16/01-31q', '02-01/02-15q']);
  });
  it('una excepción desde el primer periodo', () => {
    const c = cal('2027-01-01', F(null, 'quincena'), F('a', 'semana'));
    expect(txt(c, 'a', '2027-01-04')).toEqual(['01-01/01-03s*', '01-04/01-10s']);
    expect(txt(c, null, '2027-01-04')).toEqual(['01-01/01-15q']);
  });
  it('una excepción con la frecuencia de todas no corta nada, ni a medio periodo', () => {
    expect(txt(cal('2027-01-01', F(null, 'quincena'), F('a', 'quincena', '2027-01-16')), 'a', '2027-01-31')).toEqual(['01-01/01-15q', '01-16/01-31q']);
    expect(txt(cal('2027-01-01', F(null, 'quincena'), F('a', 'quincena', '2027-01-10')), 'a', '2027-01-31')).toEqual(['01-01/01-15q', '01-16/01-31q']);
  });
  it('el cambio de todas no corta a quien ya iba por excepción en esa frecuencia, y sus periodos pasan a ser los mismos', () => {
    const c = cal('2027-01-01', F(null, 'quincena'), F('a', 'semana', '2027-01-16'), F(null, 'semana', '2027-02-01'));
    expect(txt(c, 'a', '2027-02-08')).toEqual(['01-01/01-15q', '01-16/01-17s*', '01-18/01-24s', '01-25/01-31s', '02-01/02-07s', '02-08/02-14s']);
    expect(periodosHasta(c, 'a', '2027-03-01').slice(-3).map(claveDe)).toEqual(periodosHasta(c, null, '2027-03-01').slice(-3).map(claveDe));
  });
  it('las mismas fechas con otra frecuencia son otro periodo', () => {
    const p = { desde: '2027-02-01', hasta: '2027-02-07' };
    expect(claveDe({ ...p, cada: 'semana' })).not.toBe(claveDe({ ...p, cada: 'quincena' }));
  });
  it('el mismo día manda lo último que se escribió, sin importar en qué orden llegue', () => {
    const [primera, uno, dos] = [F(null, 'quincena'), F(null, 'semana', '2027-01-16'), F(null, 'quincena', '2027-01-16')];
    expect([dos, uno, primera].sort(porDesde)).toEqual([primera, uno, dos]);
    expect(txt(cal('2027-01-01', dos, uno, primera), null, '2027-01-31')).toEqual(['01-01/01-15q', '01-16/01-31q']);
  });
  it('un cambio no mueve los periodos de antes, y al quitarlo todo sigue como iba', () => {
    const base = [F(null, 'quincena'), F('a', 'semana', '2027-01-16')];
    const antes = cal('2027-01-01', ...base);
    const cambio = F('a', 'la_de_todas', '2027-02-08');
    const con = cal('2027-01-01', ...base, cambio);
    expect(periodosHasta(con, 'a', '2027-02-07')).toEqual(periodosHasta(antes, 'a', '2027-02-07'));
    expect(txt(con, 'a', '2027-02-16').slice(-2)).toEqual(['02-08/02-15q*', '02-16/02-28q']);
    const sin = { ...con, frecuencias: con.frecuencias.filter((f) => f !== cambio) };
    expect(periodosHasta(sin, 'a', '2027-06-30')).toEqual(periodosHasta(antes, 'a', '2027-06-30'));
  });
  it('sin la frecuencia de todas, avisa en vez de escoger una', () => {
    expect(() => frecuenciaEn(cal('2027-01-01'), null, '2027-01-01')).toThrow();
    expect(() => frecuenciaEn(cal('2027-01-01', F('a', 'la_de_todas')), 'a', '2027-01-01')).toThrow();
  });
});

describe('sin huecos ni días repetidos', () => {
  const cuatro = [
    cal('2027-01-01', F(null, 'quincena')),
    cal('2026-12-28', F(null, 'semana')),
    cal('2027-01-06', F(null, 'semana'), F(null, 'quincena', '2027-01-11'), F(null, 'semana', '2027-06-16'), F('a', 'quincena', '2027-03-01'), F('a', 'la_de_todas', '2027-08-01')),
    cal('2027-01-01', F(null, 'quincena'), F('a', 'semana', '2027-02-16'), F('a', 'la_de_todas', '2027-04-05'), F(null, 'semana', '2027-10-01'), F('a', 'quincena', '2028-02-07')),
  ];
  it.each(cuatro.map((c, i) => [i + 1, c] as const))('dos años, calendario %i', (_, c) => {
    const fin = addDays(c.inicio, 731);
    for (const k of [null, 'a', 'b']) {
      let esperado = c.inicio;
      for (const p of periodosHasta(c, k, fin)) {
        expect(p.desde).toBe(esperado);
        expect(p.hasta >= p.desde).toBe(true);
        esperado = addDays(p.hasta, 1);
        for (let d = p.desde; d <= p.hasta; d = addDays(d, 1)) {
          expect(frecuenciaEn(c, k, d)).toBe(p.cada);
          expect(periodoEn(c, k, d)).toEqual(p);
        }
        if (p.corto) continue;
        if (p.cada === 'semana') expect([weekdayOf(p.desde), weekdayOf(p.hasta)]).toEqual([0, 6]);
        else expect([['01', '16'].includes(p.desde.slice(8)), p.hasta.slice(8) === '15' || addDays(p.hasta, 1).endsWith('-01')]).toEqual([true, true]);
      }
      expect(esperado > fin).toBe(true);
    }
  });
});

it('un día del pago cae entre dos años antes y dos después de hoy, los dos incluidos', () => {
  const cerca = (hoy: string, ...dias: string[]) => dias.map((d) => diaCercano(d, hoy));
  expect(cerca('2027-01-05', '2025-01-05', '2027-01-05', '2029-01-05')).toEqual([true, true, true]);
  expect(cerca('2027-01-05', '0202-01-01', '2025-01-04', '2029-01-06', '9999-12-31')).toEqual([false, false, false, false]);
  // Hoy 29 de febrero: ni dos años antes ni dos después lo hay.
  expect(cerca('2028-02-29', '2026-02-28', '2026-03-01', '2030-02-28', '2030-03-01')).toEqual([false, true, true, false]);
  // Lo que ya empezó puede ser más viejo: solo se mira hacia adelante.
  expect(['0202-01-01', '2025-01-04', '2029-01-05', '2029-01-06', '9999-12-31'].map((d) => antesDelTope(d, '2027-01-05'))).toEqual([true, true, true, false, false]);
});

describe('lo abierto y lo cerrado', () => {
  const c = cal('2027-01-01', F(null, 'quincena'), F('a', 'semana', '2027-01-16'));
  const deA = periodosHasta(c, 'a', '2027-01-20');
  const cerrados = new Set(deA.slice(0, 2).map(claveDe));
  it('antes del inicio no hay periodo', () => {
    expect(periodoEn(c, 'a', '2026-12-31')).toBeNull();
    expect(periodoEn(c, 'a', '2027-01-01')).toEqual(deA[0]);
    expect(periodosHasta(c, 'a', '2026-12-31')).toEqual([deA[0]]);
  });
  it('el primer abierto es el más antiguo sin cerrar, el de cada coach', () => {
    expect(primerAbierto(c, 'a', new Set())).toEqual(deA[0]);
    expect(primerAbierto(c, 'a', cerrados)).toEqual(deA[2]);
    // La primera quincena es de las dos; el corto del 16 al 17 es solo de «a».
    for (const k of [null, 'b']) expect(primerAbierto(c, k, cerrados)).toMatchObject({ desde: '2027-01-16', hasta: '2027-01-31', cada: 'quincena' });
  });
  it('un día está cerrado para una coach si se cerró el periodo que le tocaba a ella', () => {
    const dias = ['2026-12-31', '2027-01-01', '2027-01-15', '2027-01-16', '2027-01-17', '2027-01-18'];
    expect(dias.map((d) => diaCerrado(c, 'a', cerrados, d))).toEqual([true, true, true, true, true, false]);
    expect(dias.map((d) => diaCerrado(c, 'b', cerrados, d))).toEqual([true, true, true, false, false, false]);
  });
  it('sin cierres nada está cerrado, tampoco antes del inicio', () => {
    expect(['2026-12-31', '2027-01-01'].map((d) => diaCerrado(c, 'a', new Set(), d))).toEqual([false, false]);
  });
});
