import { describe, expect, it } from 'vitest';
import { alguienAbrio, yaNoSeReserva } from '@/lib/booking/clase-extra';
import { HORAS_PARA_ABRIR } from '@/lib/booking/huecos';
import type { CuadroAbrir } from '@/lib/equipo/cuadro-abrir';
import { SERVER_ERROR } from '@/lib/messages';
import {
  coachDelTurno, conTachadas, deSiempreLibres, errorAlAgregar, etiquetaHora, horaInicial, noSeAgrego, otraAbierta, otrasHoras, pieTachadas, puedeSerLaTuya, queDa,
  tachaComo, tachaLaHora, textoDa, textoListoAgregar,
} from '@/lib/panel/clases/agregar';

const SIEMPRE = ['08:00', '09:00', '10:00', '18:00', '19:00', '20:00'];
const coach = (id: string, short: string) => ({ id, name: short, short, first: short, photo: null, sinCuenta: false });
/** Un día como el de `agregar` en las pruebas de navegador: su clase de las 6:00 PM está cancelada (hueco de siempre). */
const cuadro = (ocupadas: string[], turnos: Pick<CuadroAbrir, 'manana' | 'tarde'> = { manana: 'gaby', tarde: 'andrea' }): CuadroAbrir => ({
  fecha: '2026-12-10',
  horas: HORAS_PARA_ABRIR.map((time) => ({ time, deSiempre: SIEMPRE.includes(time), libre: !ocupadas.includes(time), porque: ocupadas.includes(time) ? ('hay_clase' as const) : null })),
  ...turnos,
  coaches: [coach('gaby', 'Gaby'), coach('andrea', 'Andrea'), coach('vero', 'Vero')],
  cupo: 5,
  loVen: false,
  durationMinutes: 50,
});
const conHueco = cuadro(['08:00', '09:00', '10:00', '19:00', '20:00']);
const lleno = cuadro(SIEMPRE);

describe('agregar una clase (spec 6.2, abrir6)', () => {
  it('primero las horas de siempre libres; «Otra hora» trae las demás, con las tachadas', () => {
    expect(deSiempreLibres(conHueco.horas).map((h) => h.time)).toEqual(['18:00']);
    const otras = otrasHoras(conHueco.horas);
    expect(otras).toHaveLength(15);
    expect(otras.find((h) => h.time === '08:00')).toMatchObject({ libre: false });
    expect(otras.find((h) => h.time === '07:00')).toMatchObject({ libre: true });
  });

  it('la hora con que abre: la del hueco si está libre; si no, la primera de siempre; si no, ninguna', () => {
    expect(horaInicial(conHueco.horas)).toBe('18:00');
    expect(horaInicial(conHueco.horas, '07:00')).toBe('07:00');
    expect(horaInicial(conHueco.horas, '19:00')).toBe('18:00');
    expect(horaInicial(lleno.horas)).toBeNull();
  });

  it('«Otra hora» viene abierta sin horas de siempre libres o con una hora que no es de siempre', () => {
    expect(otraAbierta(conHueco.horas, '18:00')).toBe(false);
    expect(otraAbierta(conHueco.horas, '07:00')).toBe(true);
    expect(otraAbierta(lleno.horas, null)).toBe(true);
  });

  it('la coach que viene elegida es la del turno de esa hora; si nadie lo da, la del otro; si no, la primera', () => {
    expect(coachDelTurno(conHueco, '18:00')).toBe('andrea');
    expect(coachDelTurno(conHueco, '08:00')).toBe('gaby');
    // Sin hora, la de la tarde (`elec6`, p6-linea.js:92); si no hay, la de la mañana.
    expect(coachDelTurno(conHueco, null)).toBe('andrea');
    expect(coachDelTurno(cuadro([], { manana: 'gaby', tarde: null }), null)).toBe('gaby');
    expect(coachDelTurno(cuadro([], { manana: null, tarde: 'andrea' }), '08:00')).toBe('andrea');
    expect(coachDelTurno(cuadro([], { manana: null, tarde: null }), '08:00')).toBe('gaby');
  });

  it('qué da cada coach ese día (computadora: «Da la mañana»; celular: el sol y la luna)', () => {
    expect(queDa(conHueco, 'gaby')).toBe('manana');
    expect(queDa(conHueco, 'andrea')).toBe('tarde');
    expect(queDa(conHueco, 'vero')).toBeNull();
    expect(queDa({ manana: 'vero', tarde: 'vero' }, 'vero')).toBe('todo');
    expect([textoDa('manana'), textoDa('tarde'), textoDa('todo'), textoDa(null)]).toEqual(['Da la mañana', 'Da la tarde', 'Da todo el día', 'Libre']);
  });

  it('el renglón de las tachadas (tabla de la sección 3)', () => {
    expect(pieTachadas(conHueco.horas, false)).toBe('Las tachadas ya tienen clase.');
    expect(pieTachadas(conHueco.horas, true)).toBe('Las tachadas ya pasaron o ya tienen clase.');
    expect(pieTachadas(lleno.horas, false)).toBe('Las horas del horario normal ya tienen clase. Elige otra.');
    // Hoy pudieron pasar sin tener clase.
    expect(pieTachadas(lleno.horas, true)).toBe('Las horas del horario normal ya están ocupadas o ya pasaron. Elige otra.');
    // Sin ninguna tachada no hay qué explicar.
    expect(pieTachadas(cuadro([]).horas, false)).toBeNull();
    expect(pieTachadas(cuadro([]).horas.map((h) => ({ ...h, deSiempre: false })), false)).toBeNull();
  });

  it('lo que oye el lector en cada hora', () => {
    expect(etiquetaHora({ time: '18:00', deSiempre: true, libre: true }, false)).toBe('6:00 PM');
    expect(etiquetaHora({ time: '08:00', deSiempre: true, libre: false }, false)).toBe('8:00 AM, ya hay clase');
    expect(etiquetaHora({ time: '07:00', deSiempre: false, libre: false }, true)).toBe('7:00 AM, ya pasó o ya hay clase');
  });

  it('si el servidor dice que esa hora ya no se puede, se tacha', () => {
    expect(tachaLaHora({ message: alguienAbrio('18:00'), field: 'time' })).toBe(true);
    expect(tachaLaHora({ message: yaNoSeReserva({ cierraMinutos: 60 }) })).toBe(true);
    expect(tachaLaHora({ message: 'Esa hora ya pasó.' })).toBe(true);
    expect(tachaLaHora({ message: 'No encontramos a esa coach.' })).toBe(false);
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
});
