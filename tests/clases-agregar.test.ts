import { describe, expect, it } from 'vitest';
import { alguienAbrio, yaNoSeReserva } from '@/lib/booking/clase-extra';
import { YA_HAY_OTRA } from '@/lib/booking/class-move';
import { HORAS_PARA_ABRIR } from '@/lib/booking/huecos';
import { studioInstant as at } from '@/lib/booking/time';
import type { CuadroAbrir } from '@/lib/equipo/cuadro-abrir';
import { SERVER_ERROR } from '@/lib/messages';
import {
  anotarPerdida, coachDelTurno, conTachadas, deSiempreLibres, domingoPorAgregar, errorAlAgregar, horaInicial, loQueFalta, noSeAgrego, opcionesCada, puedeSerLaTuya, queDa, seAgregaElDia, tachaComo, textoChoques, textoDa,
  textoListoAgregar, textoListoTodos, todosLos, type Cada,
} from '@/lib/panel/clases/agregar';

const SIEMPRE = ['08:00', '09:00', '10:00', '18:00', '19:00', '20:00'];
const coach = (id: string, short: string) => ({ id, name: short, short, first: short, photo: null, sinCuenta: false });
/** Un día como el de `agregar` en las pruebas de navegador: su clase de las 6:00 PM está cancelada (hueco de siempre). */
const cuadro = (ocupadas: string[], turnos: Pick<CuadroAbrir, 'manana' | 'tarde'> = { manana: 'gaby', tarde: 'andrea' }): CuadroAbrir => ({
  fecha: '2026-12-10',
  horas: HORAS_PARA_ABRIR.map((time) => ({ time, deSiempre: SIEMPRE.includes(time), libre: !ocupadas.includes(time), porque: ocupadas.includes(time) ? ('hay_clase' as const) : null })),
  ...turnos,
  coaches: [coach('gaby', 'Gaby'), coach('andrea', 'Andrea'), coach('vero', 'Vero')],
  delHorario: null,
  cupo: 5,
  loVen: false,
  durationMinutes: 50,
});
const conHueco = cuadro(['08:00', '09:00', '10:00', '19:00', '20:00']);
const lleno = cuadro(SIEMPRE);

describe('agregar una clase (spec 6.2, abrir6)', () => {
  it('las horas de siempre que siguen libres', () => {
    expect(deSiempreLibres(conHueco.horas).map((h) => h.time)).toEqual(['18:00']);
    expect(deSiempreLibres(lleno.horas)).toEqual([]);
  });

  it('la hora con que abre: la del hueco si está libre; si no, la primera de siempre; si no, ninguna', () => {
    expect(horaInicial(conHueco.horas)).toBe('18:00');
    expect(horaInicial(conHueco.horas, '07:00')).toBe('07:00');
    expect(horaInicial(conHueco.horas, '19:00')).toBe('18:00');
    expect(horaInicial(lleno.horas)).toBeNull();
    // Desde la caja de un turno de la semana: solo una hora de siempre de ese turno; si no hay, ninguna («Elige la hora»).
    expect(horaInicial(cuadro([]).horas, undefined, 'tarde')).toBe('18:00');
    expect(horaInicial(cuadro(['18:00', '19:00', '20:00']).horas, undefined, 'tarde')).toBeNull();
    expect(horaInicial(cuadro(['18:00', '19:00', '20:00']).horas)).toBe('08:00');
  });

  it('la coach que viene elegida es la del turno de esa hora; si nadie lo da, la del otro; si nadie da ninguno, ninguna', () => {
    expect(coachDelTurno(conHueco, '18:00')).toBe('andrea');
    expect(coachDelTurno(conHueco, '08:00')).toBe('gaby');
    // Sin hora, la de la tarde (`elec6`, p6-linea.js:92); si no hay, la de la mañana.
    expect(coachDelTurno(conHueco, null)).toBe('andrea');
    expect(coachDelTurno(cuadro([], { manana: 'gaby', tarde: null }), null)).toBe('gaby');
    expect(coachDelTurno(cuadro([], { manana: null, tarde: 'andrea' }), '08:00')).toBe('andrea');
    // Un día sin turno (el domingo para un evento): sin coach, como el dibujo (`c1coDe`, c1-a.js:281; decisión del usuario del
    // 2026-12-16).
    expect(coachDelTurno(cuadro([], { manana: null, tarde: null }), '08:00')).toBeNull();
    expect(coachDelTurno(cuadro([], { manana: null, tarde: null }), null)).toBeNull();
  });

  it('sin ninguna clase en pie ese día, la del horario de siempre de ese turno, con la misma regla (decisión del usuario del 2026-12-16)', () => {
    // Un día entre semana con todas sus clases canceladas o cerradas: el servidor manda las coaches del horario de siempre.
    const sinClases = { ...cuadro([], { manana: null, tarde: null }), delHorario: { manana: 'gaby', tarde: 'andrea' } };
    expect(coachDelTurno(sinClases, '08:00')).toBe('gaby');
    expect(coachDelTurno(sinClases, '18:00')).toBe('andrea');
    // Sin hora, la de la tarde (`elec6`); si nadie da el turno en el horario, la del otro.
    expect(coachDelTurno(sinClases, null)).toBe('andrea');
    expect(coachDelTurno({ ...sinClases, delHorario: { manana: 'gaby', tarde: null } }, '18:00')).toBe('gaby');
    expect(coachDelTurno({ ...sinClases, delHorario: { manana: null, tarde: 'andrea' } }, '08:00')).toBe('andrea');
    // El domingo sin horario ni clases: sin coach, como hoy.
    expect(coachDelTurno({ ...sinClases, delHorario: { manana: null, tarde: null } }, '11:00')).toBeNull();
    expect(coachDelTurno({ ...sinClases, delHorario: { manana: null, tarde: null } }, null)).toBeNull();
    // Con clases en pie (el domingo con su clase, también) manda la de la clase: el horario no se mira.
    expect(coachDelTurno(cuadro([], { manana: 'vero', tarde: null }), '18:00')).toBe('vero');
  });

  it('el botón apagado pide lo que falta: la hora, luego quién la da; con las dos, nada (c1-a.js:268)', () => {
    expect(loQueFalta(null, null)).toBe('Elige la hora');
    expect(loQueFalta(null, 'gaby')).toBe('Elige la hora');
    expect(loQueFalta('11:00', null)).toBe('Elige quién la da');
    expect(loQueFalta('11:00', 'gaby')).toBeNull();
  });

  it('qué da cada coach ese día (computadora: «Da la mañana»; celular: el sol y la luna)', () => {
    expect(queDa(conHueco, 'gaby')).toBe('manana');
    expect(queDa(conHueco, 'andrea')).toBe('tarde');
    expect(queDa(conHueco, 'vero')).toBeNull();
    expect(queDa({ manana: 'vero', tarde: 'vero' }, 'vero')).toBe('todo');
    expect([textoDa('manana'), textoDa('tarde'), textoDa('todo'), textoDa(null)]).toEqual(['Da la mañana', 'Da la tarde', 'Da todo el día', 'Libre hoy']); // «Libre hoy» siempre (decisión del usuario del 2026-12-11)
  });

  it('si el servidor dice que esa hora ya no se puede, se tacha y deja de ser de siempre libre', () => {
    const t = conTachadas(conHueco.horas, new Set(['18:00']));
    expect(deSiempreLibres(t)).toEqual([]);
    expect(t.find((h) => h.time === '18:00')).toMatchObject({ libre: false, deSiempre: true, porque: 'hay_clase' });
  });

  it('la tira dice por qué la tachó el servidor: otra clase, «ya hay clase»; ya pasó o ya cerró, «ya pasó» (bloque 8)', () => {
    expect(tachaComo({ message: alguienAbrio('18:00'), field: 'time' })).toBe('hay_clase');
    expect(tachaComo({ message: yaNoSeReserva({ cierraMinutos: 60 }) })).toBe('paso');
    expect(tachaComo({ message: 'Esa hora ya pasó.' })).toBe('paso');
    expect(tachaComo({ message: 'No encontramos a esa coach.' })).toBeNull();
    const t = conTachadas(conHueco.horas, new Set(['18:00']), new Set(['07:00']));
    expect(t.find((h) => h.time === '07:00')).toMatchObject({ libre: false, porque: 'paso' });
    expect(t.find((h) => h.time === '18:00')).toMatchObject({ libre: false, porque: 'hay_clase' });
  });

  it('la tira abre en la primera hora de siempre libre; sin ninguna, sin hora («Elige la hora»; bloque 8, punto 9)', () => {
    // Libres de siempre: solo las 18:00 (las 8, 9, 10, 19 y 20 ya tienen clase); las 6:00 está libre pero no es de siempre.
    expect(horaInicial(conHueco.horas)).toBe('18:00');
    expect(horaInicial(cuadro(['08:00']).horas)).toBe('09:00');
    expect(horaInicial(lleno.horas)).toBeNull();
  });

  it('el «Listo» (con «hoy» si es hoy)', () => {
    expect(textoListoAgregar({ dia: '2026-12-11', hoy: '2026-12-09', time: '20:00', coach: 'Cami' })).toBe('Listo. Ya hay clase el viernes 11 a las 8:00 PM con Cami.');
    expect(textoListoAgregar({ dia: '2026-12-09', hoy: '2026-12-09', time: '13:00', coach: 'Cami' })).toBe('Listo. Ya hay clase hoy a la 1:00 PM con Cami.');
  });

  it('el error: el del servidor si dice qué pasó, el de la hoja si no, y sin red lo dice; ya cerrada, siempre dice que no se agregó', () => {
    const choca = { message: alguienAbrio('18:00'), field: 'time' };
    expect(errorAlAgregar(choca)).toBe('Alguien acaba de agregar una clase a las 6:00 PM. Elige otra hora.');
    expect(errorAlAgregar({ message: SERVER_ERROR })).toBe('No se pudo agregar la clase. Vuelve a intentar.');
    expect(errorAlAgregar(null)).toBe('No se pudo agregar la clase. Revisa tu internet y vuelve a intentar.');
    expect(noSeAgrego(choca)).toBe('No se pudo agregar la clase. Alguien acaba de agregar una clase a las 6:00 PM. Elige otra hora.');
    expect(noSeAgrego(null)).toBe('No se pudo agregar la clase. Revisa tu internet y vuelve a intentar.');
  });

  it('si un intento a esa hora se quedó sin respuesta y el reintento choca, no dice que fue alguien más: puede ser la suya', () => {
    const choca = { message: alguienAbrio('18:00'), field: 'time' };
    expect(puedeSerLaTuya('18:00')).toBe('Ya hay clase a las 6:00 PM: puede ser la que acabas de agregar. Revisa el día.');
    expect(errorAlAgregar(choca, '18:00')).toBe(puedeSerLaTuya('18:00'));
    expect(noSeAgrego(choca, '18:00')).toBe(puedeSerLaTuya('18:00'));
    // Lo demás se dice igual.
    expect(errorAlAgregar({ message: 'Esa hora ya pasó.' }, '18:00')).toBe('Esa hora ya pasó.');
    expect(errorAlAgregar(null, '18:00')).toBe('No se pudo agregar la clase. Revisa tu internet y vuelve a intentar.');
  });

  // Un intento sin respuesta a esa hora pudo crear la clase de ese día con cualquier elección: el choque en la hora puede ser
  // la suya. «A esa hora ya hay otra clase.» (el horario de siempre) solo si el perdido fue con «Todos»: un «Solo» no lo toca
  // (decisión del usuario del 2026-12-16).
  describe('los intentos sin respuesta, por elección y hora', () => {
    const choca = { message: alguienAbrio('18:00'), field: 'time' };
    const yaHayOtra = { message: YA_HAY_OTRA };
    /** Lo que hace la hoja con cada respuesta: qué perdida le toca y el error que enseña. */
    const intento = (perdidas: Set<string>, cada: Cada, time: string, r: { message: string; field?: string } | null) => {
      const { perdida, conTodos } = anotarPerdida(perdidas, cada, time, r);
      return { error: errorAlAgregar(r, perdida, conTodos), aviso: noSeAgrego(r, perdida, conTodos) };
    };
    const ALGUIEN = 'Alguien acaba de agregar una clase a las 6:00 PM. Elige otra hora.';

    it('«Todos» perdido y reintento «Todos» que dice que ya hay otra clase: puede ser la suya', () => {
      const perdidas = new Set<string>();
      intento(perdidas, 'todas', '18:00', null);
      expect(intento(perdidas, 'todas', '18:00', yaHayOtra)).toEqual({ error: puedeSerLaTuya('18:00'), aviso: puedeSerLaTuya('18:00') });
    });
    it('«Todos» perdido y reintento «Todos» que choca en la hora (la clase de ese día): también puede ser la suya', () => {
      const perdidas = new Set<string>();
      intento(perdidas, 'todas', '18:00', null);
      expect(intento(perdidas, 'todas', '18:00', choca).error).toBe(puedeSerLaTuya('18:00'));
    });
    it('«Solo» perdido y reintento «Todos» que dice que ya hay otra clase: el error de siempre (un «Solo» no toca el horario de siempre)', () => {
      const perdidas = new Set<string>();
      intento(perdidas, 'una', '18:00', null);
      expect(intento(perdidas, 'todas', '18:00', yaHayOtra)).toEqual({ error: YA_HAY_OTRA, aviso: `No se pudo agregar la clase. ${YA_HAY_OTRA}` });
    });
    it('«Solo» perdido y reintento «Todos» que choca en la hora: puede ser la que creó el «Solo»', () => {
      const perdidas = new Set<string>();
      intento(perdidas, 'una', '18:00', null);
      expect(intento(perdidas, 'todas', '18:00', choca)).toEqual({ error: puedeSerLaTuya('18:00'), aviso: puedeSerLaTuya('18:00') });
    });
    it('«Todos» perdido y reintento «Solo» que choca en la hora: puede ser la de esta semana que creó el «Todos»', () => {
      const perdidas = new Set<string>();
      intento(perdidas, 'todas', '18:00', null);
      expect(intento(perdidas, 'una', '18:00', choca)).toEqual({ error: puedeSerLaTuya('18:00'), aviso: puedeSerLaTuya('18:00') });
    });
    it('«Todos» perdido y reintento «Solo» que dice que ya hay otra clase: puede ser la suya', () => {
      const perdidas = new Set<string>();
      intento(perdidas, 'todas', '18:00', null);
      expect(intento(perdidas, 'una', '18:00', yaHayOtra).error).toBe(puedeSerLaTuya('18:00'));
    });
    it('«Solo» perdido y reintento «Solo» que choca en la hora: puede ser la suya, como antes', () => {
      const perdidas = new Set<string>();
      intento(perdidas, 'una', '18:00', null);
      expect(intento(perdidas, 'una', '18:00', choca)).toEqual({ error: puedeSerLaTuya('18:00'), aviso: puedeSerLaTuya('18:00') });
    });
    it('con «Solo» perdido, que ya haya otra clase sin decir la hora sigue siendo el error de siempre', () => {
      const perdidas = new Set<string>();
      intento(perdidas, 'una', '18:00', null);
      expect(intento(perdidas, 'una', '18:00', yaHayOtra).error).toBe(YA_HAY_OTRA);
    });
    it('perdido a otra hora, o sin ninguno perdido: el error de siempre', () => {
      const perdidas = new Set<string>();
      expect(intento(perdidas, 'una', '18:00', choca).error).toBe(ALGUIEN);
      intento(perdidas, 'todas', '19:00', null);
      expect(intento(perdidas, 'todas', '18:00', yaHayOtra).error).toBe(YA_HAY_OTRA);
      expect(intento(perdidas, 'una', '18:00', choca).error).toBe(ALGUIEN);
    });
  });
});

describe('«Todos los lunes» y el renglón «Agregar» (crítica 1, F2)', () => {
  it('el día que se repite, en plural', () => {
    expect(todosLos('2026-12-14')).toBe('Todos los lunes');
    expect(todosLos('2026-12-12')).toBe('Todos los sábados');
    expect(todosLos('2026-12-13')).toBe('Todos los domingos');
    expect(opcionesCada('2026-12-11')).toEqual([
      { value: 'una', label: 'Solo esta semana' },
      { value: 'todas', label: 'Todos los viernes' },
    ]);
  });

  it('el «Listo» (c1agrListo)', () => {
    expect(textoListoTodos({ dia: '2026-12-14', time: '11:00', coach: 'Cami' })).toBe('Listo. Hay clase todos los lunes a las 11:00 AM con Cami.');
    expect(textoListoTodos({ dia: '2026-12-13', time: '13:00', coach: 'Ross' })).toBe('Listo. Hay clase todos los domingos a la 1:00 PM con Ross.');
  });

  it('las fechas que se quedan como están (spec §5)', () => {
    expect(textoChoques([])).toBeNull();
    expect(textoChoques(['2026-12-28'])).toBe('El lunes 28 ya hay clase a esa hora: se queda como está.');
    expect(textoChoques(['2026-12-28', '2027-01-04'])).toBe('El lunes 28 y el lunes 4 ya tienen clase a esa hora: se quedan como están.');
    expect(textoChoques(['2026-12-21', '2026-12-28', '2027-01-04'])).toBe('El lunes 21, el lunes 28 y el lunes 4 ya tienen clase a esa hora: se quedan como están.');
  });

  it('«Agregar» sale en un día con alguna hora que aún se puede agregar; el domingo, arriba, si no sale en la semana', () => {
    const v = { armadoHasta: '2026-12-21' };
    const ahora = at('2026-12-09', '10:00');
    expect(seAgregaElDia('2026-12-09', ahora, v)).toBe(true);
    // Ya pasaron todas sus horas (la última es a las 9:00 PM).
    expect(seAgregaElDia('2026-12-09', at('2026-12-09', '21:30'), v)).toBe(false);
    // Más allá de lo armado.
    expect(seAgregaElDia('2026-12-22', ahora, v)).toBe(false);
    expect(domingoPorAgregar('2026-12-07', 6, ahora, v)).toBe('2026-12-13');
    expect(domingoPorAgregar('2026-12-07', 7, ahora, v)).toBeNull();
    expect(domingoPorAgregar('2026-12-21', 6, ahora, v)).toBeNull();
  });
});
