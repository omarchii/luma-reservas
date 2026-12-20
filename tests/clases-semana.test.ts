import { describe, expect, it } from 'vitest';
import type { CancelOrigen } from '@/lib/booking/class-cancel';
import { studioInstant } from '@/lib/booking/time';
import {
  etiquetaDeCierre,
  etiquetaDeClase,
  gruposPorCoach,
  horaCorta,
  llegaronDeClase,
  loQueNoRegreso,
  porAbrir,
  QUEDO_COMO_ESTABA,
  rangoLargo,
  renglonesDelTurno,
  resumenDeSemana,
  resumenDelDia,
  seAgregaEnElTurno,
  sePuedeAbrirYa,
  textoListoSemana,
  tituloDeSemana,
  turnosDeLaSemana,
} from '@/lib/panel/clases/semana';

const coach = (id: string) => ({ id, name: id, short: id, first: id, photo: null });
type O = Partial<{ id: string; time: string; ocupados: number; faltaron: number | null; cupo: number; terminada: boolean; status: 'programada' | 'cancelada'; coach: string; origen: CancelOrigen }>;
const clase = (o: O) => ({
  id: o.id ?? o.time ?? 'x', time: o.time ?? '08:00', durationMinutes: 50, coach: coach(o.coach ?? 'cami'), ocupados: o.ocupados ?? 0,
  faltaron: o.faltaron ?? null, cupo: o.cupo ?? 5, status: o.origen ? ('cancelada' as const) : (o.status ?? ('programada' as const)), terminada: o.terminada ?? false,
  extra: false, ajustada: false, cancelada: o.origen ? { origen: o.origen, por: null } : null, abiertaSola: false, cerrable: false,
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
    expect(resumenDeSemana(s, { esCoach: true, pasada: false })).toBe('Das 2 clases · van 7 de 10 lugares · 1 llena');
  });
  it('una semana pasada: llegaron X de Y y las faltas', () => {
    const s = [dia('2026-11-24', [clase({ ocupados: 4, faltaron: 1, terminada: true }), clase({ time: '09:00', ocupados: 1, faltaron: 0, terminada: true })], true)];
    expect(resumenDeSemana(s, { esCoach: false, pasada: true })).toBe('2 clases · llegaron 4 de 5 · 1 faltó');
    expect(resumenDeSemana(s, { esCoach: true, pasada: true })).toBe('Diste 2 clases · llegaron 4 de 5 · 1 faltó');
    // El pie del día: el número en grande y el resto (`b1-w1-p b6-wp`, p6-linea.js:173).
    expect(resumenDelDia(s[0])).toEqual({ n: 4, texto: 'llegaron', faltaron: '1 faltó' });
    expect(resumenDelDia(dia('x', [clase({ ocupados: 1, faltaron: 0, terminada: true })], true))).toEqual({ n: 1, texto: 'llegó', faltaron: null });
    // Una de hoy sin su lista no dice cuántas llegaron.
    expect(etiquetaDeClase({ ...clase({ ocupados: 5, faltaron: 0, terminada: true }), sinMarcar: 2 })).toBe('8:00 AM, 5 de 5, ya terminó');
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

describe('los renglones de un turno (p1-linea.js:176-187 y 208-219)', () => {
  it('las clases seguidas de una misma coach van juntas', () => {
    const g = gruposPorCoach([clase({ time: '08:00', coach: 'a' }), clase({ time: '09:00', coach: 'a' }), clase({ time: '10:00', coach: 'b' })]);
    expect(g.map((x) => [x.coach.id, x.clases.length])).toEqual([['a', 2], ['b', 1]]);
  });
  const ver = (clases: ReturnType<typeof clase>[], huecos: string[]) =>
    renglonesDelTurno(clases, huecos).map((g) => [g.coach.id, g.renglones.map((r) => (r.clase ? r.hora : `+${r.hora}`))]);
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
  it('sin clases no hay renglones: los huecos de un turno vacío son un solo botón', () => {
    expect(ver([], ['18:00', '19:00'])).toEqual([]);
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
  it('una clase de un día sin abrir se nombra «sin abrir»; la cancelada sigue «cancelada» (crítica 1, F1)', () => {
    expect(etiquetaDeClase(clase({ time: '18:00' }), false, true)).toBe('6:00 PM, sin abrir');
    expect(etiquetaDeClase(clase({ time: '18:00', coach: 'Andrea' }), true, true)).toBe('6:00 PM con Andrea, sin abrir');
    expect(etiquetaDeClase(clase({ status: 'cancelada' }), false, true)).toBe('8:00 AM, cancelada');
  });
});

describe('loQueNoRegreso (el «Deshacer» de «Abrir ya toda la semana»; `des8`, ELECCIONES-P8 C)', () => {
  it('si todo regresó: nada que contar (sale «Listo, quedó como estaba.»)', () => {
    expect(loQueNoRegreso({ siguenAbiertos: [], horasQueNoEntraron: [] })).toEqual([]);
    expect(QUEDO_COMO_ESTABA).toBe('Listo, quedó como estaba.');
  });
  it('un día que se queda abierto: ya tiene alumnas anotadas (con reserva o en su lista de espera)', () =>
    expect(loQueNoRegreso({ siguenAbiertos: ['2026-12-17'], horasQueNoEntraron: [] })).toEqual([
      { tipo: 'abierto', titulo: 'El jueves 17 sigue abierto', porque: 'Ya tiene alumnas anotadas.' },
    ]));
  it('una hora del horario que no entró: ya hay otra clase', () =>
    expect(loQueNoRegreso({ siguenAbiertos: [], horasQueNoEntraron: [{ fecha: '2026-12-18', hora: '19:00' }] })).toEqual([
      { tipo: 'noEntro', titulo: 'No entró la clase del viernes 18 a las 7:00 PM', porque: 'A esa hora ya hay otra clase.' },
    ]));
  it('un renglón por día y por hora: primero los días, luego las horas; «a la 1:00 PM»', () =>
    expect(
      loQueNoRegreso({
        siguenAbiertos: ['2026-12-17', '2026-12-19'],
        horasQueNoEntraron: [{ fecha: '2026-12-18', hora: '13:00' }, { fecha: '2026-12-18', hora: '19:00' }],
      }).map((r) => r.titulo),
    ).toEqual(['El jueves 17 sigue abierto', 'El sábado 19 sigue abierto', 'No entró la clase del viernes 18 a la 1:00 PM', 'No entró la clase del viernes 18 a las 7:00 PM']));
});

describe('lo cerrado en la semana: solo «Cerrado», una vez (decisión del usuario, 2026-12-11)', () => {
  const HUECOS = ['09:00', '19:00'];
  const ver = (clases: ReturnType<typeof clase>[], huecos = HUECOS, ahora = studioInstant('2026-12-09', '07:00')) =>
    turnosDeLaSemana({ fecha: '2026-12-09', clases }, huecos, ahora).map((t) => [t.turno, t.clases.map((c) => c.time), t.huecos, t.cerrado]);
  const [m8, t18] = [clase({ time: '08:00' }), clase({ time: '18:00' })];

  it('nada cerrado: cada turno con sus clases (también la cancelada sola) y sus huecos', () => {
    expect(ver([m8, clase({ time: '09:00', origen: 'clase' }), t18])).toEqual([
      ['manana', ['08:00', '09:00'], ['09:00'], false],
      ['tarde', ['18:00'], ['19:00'], false],
    ]);
  });
  it('la tarde cerrada: sin sus canceladas (tampoco la que se canceló sola) ni sus huecos; la mañana sigue igual', () => {
    const tarde = [clase({ time: '17:00', origen: 'clase' }), clase({ time: '18:00', origen: 'tarde' }), clase({ time: '19:00', origen: 'tarde' })];
    expect(ver([m8, clase({ time: '09:00', origen: 'clase' }), ...tarde])).toEqual([
      ['manana', ['08:00', '09:00'], ['09:00'], false],
      ['tarde', [], [], true],
    ]);
  });
  it('el día cerrado, o las dos partes cerradas por separado: un solo «Cerrado»', () => {
    expect(ver([clase({ time: '08:00', origen: 'dia' }), clase({ time: '18:00', origen: 'dia' })])).toEqual([['dia', [], [], true]]);
    expect(ver([clase({ time: '08:00', origen: 'manana' }), clase({ time: '18:00', origen: 'tarde' })])).toEqual([['dia', [], [], true]]);
    expect(ver([clase({ time: '18:00', origen: 'dia' })])).toEqual([['dia', [], [], true]]); // a la coach, solo las suyas
  });
  it('el día cerrado con una clase que ya había empezado y se queda: esa clase y «Cerrado» una vez', () => {
    expect(ver([m8, clase({ time: '09:00', origen: 'dia' }), clase({ time: '18:00', origen: 'dia' })])).toEqual([
      ['manana', ['08:00'], [], false],
      ['tarde', [], [], true],
    ]);
    expect(ver([t18, clase({ time: '19:00', origen: 'dia' })])).toEqual([
      ['manana', [], [], false],
      ['tarde', ['18:00'], [], true],
    ]);
  });
  it('un turno cerrado con una clase en pie: la clase y, después, «Cerrado»', () => {
    expect(ver([m8, clase({ time: '09:00', origen: 'manana' }), t18])).toEqual([
      ['manana', ['08:00'], [], true],
      ['tarde', ['18:00'], ['19:00'], false],
    ]);
  });
  it('lo que se volvió a abrir ya no dice «Cerrado», como en el día; lo que no volvió no sale «Cancelada»', () => {
    const tarde = [m8, clase({ time: '18:00', origen: 'tarde' }), clase({ time: '19:00' })];
    for (const ahora of [studioInstant('2026-12-09', '18:10'), studioInstant('2026-12-10', '09:00')])
      expect(ver(tarde, [], ahora)).toEqual([
        ['manana', ['08:00'], [], false],
        ['tarde', ['19:00'], [], false],
      ]);
    // Cerrado temprano y vuelto a abrir a mediodía: solo la mañana, también en la noche.
    expect(ver([clase({ time: '08:00', origen: 'dia' }), t18], [], studioInstant('2026-12-09', '22:00'))).toEqual([
      ['manana', [], [], true],
      ['tarde', ['18:00'], [], false],
    ]);
  });
  it('para el lector, con su día y su turno', () => {
    expect(etiquetaDeCierre('2026-12-23', 'tarde')).toBe('Cerrado el miércoles 23 en la tarde');
    expect(etiquetaDeCierre('2026-12-23', 'manana')).toBe('Cerrado el miércoles 23 en la mañana');
    expect(etiquetaDeCierre('2026-12-23', 'dia')).toBe('Cerrado el miércoles 23');
  });
});

describe('el «Listo» de «Abrir ya toda la semana»: nunca dice que ven un día que no ven', () => {
  const V = { vistaHasta: '2026-12-18', abiertosAntes: [] as string[], descansa: [6], descansosConClase: [] as string[] };
  const semana = (desde: string, cuantos = 6, abiertos: string[] = []) =>
    Array.from({ length: cuantos }, (_, i) => new Date(Date.parse(`${desde}T12:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10)).map((f) => ({ ...dia(f, []), abierto: abiertos.includes(f) }));
  const LUN = semana('2026-12-21');
  const TRES = ['2026-12-21', '2026-12-22', '2026-12-23'];

  it('si nada queda en medio, el de siempre; un domingo de descanso sin clases no cuenta', () => {
    expect(textoListoSemana(LUN, TRES, { ...V, vistaHasta: '2026-12-19' })).toBe('Listo. Las alumnas ya pueden reservar hasta el miércoles 23.');
    expect(textoListoSemana(LUN, TRES, { ...V, abiertosAntes: ['2026-12-19'] })).toBe('Listo. Las alumnas ya pueden reservar hasta el miércoles 23.');
  });
  it('si queda un día sin abrir antes, de qué día a qué día', () => {
    expect(textoListoSemana(LUN, TRES, V)).toBe('Listo. Las alumnas ya pueden reservar del lunes 21 al miércoles 23.');
    // Un domingo con una clase agregada sí cuenta.
    expect(textoListoSemana(LUN, TRES, { ...V, vistaHasta: '2026-12-19', descansosConClase: ['2026-12-20'] })).toBe('Listo. Las alumnas ya pueden reservar del lunes 21 al miércoles 23.');
  });
  it('si solo se abrió uno', () => {
    expect(textoListoSemana(LUN, ['2026-12-21'], V)).toBe('Listo. Las alumnas ya pueden reservar el lunes 21.');
  });
  it('hasta el último que ya ven, aunque ese estuviera abierto de antes', () => {
    expect(textoListoSemana(semana('2026-12-21', 6, ['2026-12-26']), [...TRES, '2026-12-24', '2026-12-25'], { ...V, abiertosAntes: ['2026-12-26'] })).toBe('Listo. Las alumnas ya pueden reservar del lunes 21 al sábado 26.');
  });
  it('el domingo que no sale en la semana no se nombra', () => {
    expect(textoListoSemana(LUN, [...LUN.map((d) => d.fecha), '2026-12-27'], V)).toBe('Listo. Las alumnas ya pueden reservar del lunes 21 al sábado 26.');
  });
  it('entre dos meses, con su mes', () => {
    expect(textoListoSemana(semana('2026-12-28'), ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01'], V)).toBe(
      'Listo. Las alumnas ya pueden reservar del lunes 28 de diciembre al viernes 1 de enero.',
    );
  });
});

describe('un turno vacío de la semana: «Agregar una clase», aunque no tenga horas de siempre (`semVacio`; bloque 8, `sem8`)', () => {
  const v = { armadoHasta: '2026-12-19' };
  const ahora = studioInstant('2026-12-11', '15:30');
  it('un día que viene, hasta lo armado, en los dos turnos', () => {
    expect(seAgregaEnElTurno('2026-12-12', 'tarde', ahora, v)).toBe(true);
    expect(seAgregaEnElTurno('2026-12-19', 'manana', ahora, v)).toBe(true);
    expect(seAgregaEnElTurno('2026-12-21', 'tarde', ahora, v)).toBe(false); // aún no se arma
  });
  it('hoy, solo el turno al que aún le queda alguna hora; un día que pasó, no', () => {
    expect(seAgregaEnElTurno('2026-12-11', 'manana', ahora, v)).toBe(false);
    expect(seAgregaEnElTurno('2026-12-11', 'tarde', ahora, v)).toBe(true);
    expect(seAgregaEnElTurno('2026-12-11', 'tarde', studioInstant('2026-12-11', '21:00'), v)).toBe(false);
    expect(seAgregaEnElTurno('2026-12-10', 'tarde', ahora, v)).toBe(false);
  });
});
