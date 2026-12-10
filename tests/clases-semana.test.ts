import { describe, expect, it } from 'vitest';
import {
  etiquetaDeClase,
  gruposPorCoach,
  horaCorta,
  llegaronDeClase,
  porAbrir,
  rangoLargo,
  renglonesDelTurno,
  resumenDeSemana,
  resumenDelDia,
  sePuedeAbrirYa,
  textoDeshacerSemana,
  tituloDeSemana,
} from '@/lib/panel/clases/semana';

const coach = (id: string) => ({ id, name: id, short: id, first: id, photo: null });
type O = Partial<{ id: string; time: string; ocupados: number; faltaron: number | null; cupo: number; terminada: boolean; status: 'programada' | 'cancelada'; coach: string }>;
const clase = (o: O) => ({
  id: o.id ?? o.time ?? 'x', time: o.time ?? '08:00', durationMinutes: 50, coach: coach(o.coach ?? 'cami'), ocupados: o.ocupados ?? 0,
  faltaron: o.faltaron ?? null, cupo: o.cupo ?? 5, status: o.status ?? ('programada' as const), terminada: o.terminada ?? false,
  extra: false, ajustada: false, cancelada: null,
});
const dia = (fecha: string, clases: ReturnType<typeof clase>[], pasado = false) => ({ fecha, pasado, abierto: true, abreEl: null, abiertoAntes: false, clases });

describe('la semana en palabras (p4, `sem6`)', () => {
  it('qué semana es', () => {
    expect(tituloDeSemana('2026-12-07', '2026-12-07')).toBe('Esta semana');
    expect(tituloDeSemana('2026-12-14', '2026-12-07')).toBe('La semana que sigue');
    expect(tituloDeSemana('2026-11-30', '2026-12-07')).toBe('La semana pasada');
    expect(tituloDeSemana('2026-11-23', '2026-12-07')).toBe('Hace dos semanas');
    expect(tituloDeSemana('2026-11-09', '2026-12-07')).toBe('Hace 4 semanas');
    expect(tituloDeSemana('2026-12-21', '2026-12-07')).toBe('En dos semanas');
  });
  it('del primero al último día que trae', () => {
    expect(rangoLargo(['2026-12-07', '2026-12-12'])).toBe('Del 7 al 12 de diciembre');
    expect(rangoLargo(['2026-11-30', '2026-12-05'])).toBe('Del 30 de nov al 5 de dic');
  });
  it('lo que viene: clases, lugares y llenas; a la coach, «Das»', () => {
    const s = [dia('2026-12-07', [clase({ ocupados: 5 }), clase({ time: '09:00', ocupados: 2 }), clase({ time: '10:00', status: 'cancelada' })])];
    expect(resumenDeSemana(s, { esCoach: false, pasada: false })).toBe('2 clases · van 7 de 10 lugares · 1 llena');
    expect(resumenDeSemana(s, { esCoach: true, pasada: false })).toBe('Das 2 clases · van 7 de 10 lugares');
  });
  it('una semana pasada: llegaron X de Y y las faltas', () => {
    const s = [dia('2026-11-24', [clase({ ocupados: 4, faltaron: 1, terminada: true }), clase({ time: '09:00', ocupados: 1, faltaron: 0, terminada: true })], true)];
    expect(resumenDeSemana(s, { esCoach: false, pasada: true })).toBe('2 clases · llegaron 4 de 5 · 1 faltó');
    expect(resumenDeSemana(s, { esCoach: true, pasada: true })).toBe('Diste 2 clases · llegaron 4 de 5 · 1 faltó');
    // El pie del día: el número en grande y el resto (`b1-w1-p b6-wp`, p6-linea.js:173).
    expect(resumenDelDia(s[0])).toEqual({ n: 4, texto: 'llegaron · 1 faltó' });
    expect(resumenDelDia(dia('x', [clase({ ocupados: 1, faltaron: 0, terminada: true })], true))).toEqual({ n: 1, texto: 'llegó' });
    // Lo que dice el lector de cada clase pasada (p6-linea.js:172).
    expect(llegaronDeClase({ ocupados: 4, faltaron: 1 })).toBe('3 llegaron y 1 faltó');
    expect(llegaronDeClase({ ocupados: 1, faltaron: 0 })).toBe('1 llegó');
    expect(llegaronDeClase({ ocupados: 0, faltaron: 0 })).toBe('sin reservas');
  });
  it('sin clases en toda la semana no hay «van 0 de 0»', () => {
    const s = [dia('2026-12-07', []), dia('2026-12-08', [clase({ status: 'cancelada' })])];
    expect(resumenDeSemana(s, { esCoach: false, pasada: false })).toBe('Sin clases');
    expect(resumenDeSemana(s, { esCoach: false, pasada: true })).toBe('Sin clases');
    expect(resumenDeSemana(s, { esCoach: true, pasada: false })).toBe('No das clases');
    expect(resumenDeSemana(s, { esCoach: true, pasada: true })).toBe('No diste clases');
  });
  it('qué días se pueden abrir ya: los que aún no ven y ya están armados (`sePuedeAbrir`)', () => {
    const v = { armadoHasta: '2026-12-17' };
    const sinVer = (fecha: string) => ({ ...dia(fecha, []), abierto: false, abreEl: '2026-12-10' });
    const s = [dia('2026-12-14', []), sinVer('2026-12-16'), sinVer('2026-12-17'), sinVer('2026-12-18')];
    expect(porAbrir(s, v).map((d) => d.fecha)).toEqual(['2026-12-16', '2026-12-17']);
    expect(sePuedeAbrirYa(s[2], v)).toBe(true);
    expect(sePuedeAbrirYa(s[3], v)).toBe(false); // después de lo armado: el servidor lo rechaza
    expect(sePuedeAbrirYa(s[0], v)).toBe(false); // ya lo ven
    expect(sePuedeAbrirYa({ ...sinVer('2026-12-01'), pasado: true }, v)).toBe(false); // ya pasó
  });
});

describe('los renglones de un turno (p1-linea.js:176-187 y 213-219)', () => {
  it('las clases seguidas de una misma coach van juntas', () => {
    const g = gruposPorCoach([clase({ time: '08:00', coach: 'a' }), clase({ time: '09:00', coach: 'a' }), clase({ time: '10:00', coach: 'b' })]);
    expect(g.map((x) => [x.coach.id, x.clases.length])).toEqual([['a', 2], ['b', 1]]);
  });
  const ver = (clases: ReturnType<typeof clase>[], huecos: string[]) =>
    renglonesDelTurno(clases, huecos).map((g) => [g.coach?.id ?? null, g.renglones.map((r) => (r.clase ? r.hora : `+${r.hora}`))]);
  it('cada hueco va en su hora, entre las clases', () => {
    expect(ver([clase({ time: '08:00', coach: 'a' }), clase({ time: '10:00', coach: 'a' })], ['09:00'])).toEqual([['a', ['08:00', '+09:00', '10:00']]]);
    expect(ver([clase({ time: '08:00', coach: 'a' }), clase({ time: '10:00', coach: 'b' })], ['09:00', '11:00'])).toEqual([['a', ['08:00', '+09:00']], ['b', ['10:00', '+11:00']]]);
  });
  it('un hueco antes de la primera clase va bajo la primera coach', () => {
    expect(ver([clase({ time: '09:00', coach: 'a' })], ['08:00'])).toEqual([['a', ['+08:00', '09:00']]]);
  });
  it('una cancelada y su hora libre: primero la cancelada', () => {
    expect(ver([clase({ time: '08:00', coach: 'a', status: 'cancelada' })], ['08:00'])).toEqual([['a', ['08:00', '+08:00']]]);
  });
  it('sin clases, los huecos van sin coach; sin nada, no hay renglones', () => {
    expect(ver([], ['18:00', '19:00'])).toEqual([[null, ['+18:00', '+19:00']]]);
    expect(ver([], [])).toEqual([]);
  });
  it('la hora sin AM ni PM: el turno ya lo dice', () => {
    expect(horaCorta('08:00')).toBe('8:00');
    expect(horaCorta('18:30')).toBe('6:30');
    expect(horaCorta('12:00')).toBe('12:00');
  });
});

describe('lo que dice el lector de cada clase (`semEt`, p1-linea.js:201-202)', () => {
  it('cancelada, llena, los lugares que quedan o quién llegó', () => {
    expect(etiquetaDeClase(clase({ status: 'cancelada' }))).toBe('8:00 AM, cancelada');
    expect(etiquetaDeClase(clase({ ocupados: 5 }))).toBe('8:00 AM, llena');
    expect(etiquetaDeClase(clase({ ocupados: 4 }))).toBe('8:00 AM, queda 1 lugar');
    expect(etiquetaDeClase(clase({ time: '18:00', ocupados: 2 }))).toBe('6:00 PM, quedan 3 lugares');
    expect(etiquetaDeClase(clase({ ocupados: 4, faltaron: 1, terminada: true }))).toBe('8:00 AM, 3 llegaron y 1 faltó');
  });
  it('con el turno repartido, también con quién', () => {
    expect(etiquetaDeClase(clase({ ocupados: 5, coach: 'Ross' }), true)).toBe('8:00 AM con Ross, llena');
  });
});

describe('textoDeshacerSemana (el «Deshacer» de «Abrir ya toda la semana»; spec 11)', () => {
  it('si ningún día tenía reservas: el de siempre', () => expect(textoDeshacerSemana([])).toBe('Listo, quedó como estaba.'));
  it('un día se queda abierto', () => expect(textoDeshacerSemana(['2026-12-18'])).toBe('Listo. El viernes 18 se queda abierto: ya tiene reservas.'));
  it('dos o más', () =>
    expect(textoDeshacerSemana(['2026-12-17', '2026-12-18'])).toBe('Listo. El jueves 17 y el viernes 18 se quedan abiertos: ya tienen reservas.'));
});
