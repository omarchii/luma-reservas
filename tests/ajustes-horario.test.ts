import { describe, expect, it } from 'vitest';
import {
  agregarFila,
  apoyoDeDias,
  apoyoDelTurno,
  apoyoDelTurnoEnCelular,
  baseEn,
  botonDeDias,
  botonDelTurno,
  cambioGuardado,
  conFecha,
  domingoCerrado,
  eleccionEn,
  estaLleno,
  etiquetaDeLaHora,
  fechaCorta,
  filasDe,
  gruposDelTurno,
  horasCortas,
  horasLargas,
  opcionesDeHora,
  textoListo,
  textoListoDias,
  tocarHora,
} from '@/app/panel/ajustes/horario/logica';
import type { CoachView } from '@/lib/alumna/horario';
import type { HoraDelTurno, TurnoHorario } from '@/lib/equipo/horario';

const JOSE = 'c-jose';
const CAMI = 'c-cami';
const ROSS = 'c-ross';
const ANDY = 'c-andy';
const VERO = 'c-vero';
const coach = (id: string, short: string): CoachView => ({ id, name: short, short, first: short, photo: null });
const COACHES: CoachView[] = [coach(JOSE, 'José'), coach(CAMI, 'Cami'), coach(ROSS, 'Ross'), coach(ANDY, 'Andy'), coach(VERO, 'Vero')];
const horas = (coachId: string, ...times: string[]): HoraDelTurno[] => times.map((time) => ({ time, coachId, durationMinutes: 50 }));
const LUNES_TARDE: TurnoHorario = { weekday: 0, turno: 'tarde', hoy: horas(JOSE, '18:00', '19:00', '20:00'), cambios: [], marca: 'm1' };
/** El día de la prueba, en Cancún: las fechas de diciembre van sin mes. */
const HOY = '2026-12-09';
const OPCIONES = ['2026-12-21', '2026-12-28', '2027-01-04'];

describe('el horario de siempre (C2 y crítica 1, F3)', () => {
  it('las horas y las fechas como en el dibujo (hsTxt y hsCorto)', () => {
    expect(horasLargas(['18:00', '19:00', '20:00'])).toBe('6:00, 7:00 y 8:00 PM');
    expect(horasCortas(['08:00', '09:00', '10:00'])).toBe('8, 9 y 10 AM');
    expect(horasCortas(['08:30'])).toBe('8:30 AM');
    expect(horasLargas(['11:00', '12:00'])).toBe('11:00 AM y 12:00 PM');
    expect(fechaCorta('2026-12-21', HOY)).toBe('Lun 21');
  });

  it('una fecha de otro mes lleva su mes; el año, solo si es el mismo mes de otro año', () => {
    expect(fechaCorta('2027-01-04', HOY)).toBe('Lun 4 ene');
    expect(fechaCorta('2027-02-08', HOY)).toBe('Lun 8 feb');
    expect(fechaCorta('2027-12-06', HOY)).toBe('Lun 6 dic 2027');
  });

  it('el domingo siempre sale; cerrado mientras no tenga clases hoy ni guardadas para después (F3·1)', () => {
    expect(domingoCerrado({ turnos: [LUNES_TARDE] })).toBe(true);
    expect(domingoCerrado({ turnos: [{ ...LUNES_TARDE, weekday: 6 }] })).toBe(false);
    expect(domingoCerrado({ turnos: [{ ...LUNES_TARDE, weekday: 6, hoy: [], cambios: [{ desde: '2026-12-27', horas: horas(CAMI, '09:00') }] }] })).toBe(false);
  });

  it('cada coach del turno en su renglón, en el orden de su primera hora (F3·1)', () => {
    expect(gruposDelTurno([...horas(CAMI, '19:00', '20:00'), ...horas(JOSE, '18:00')])).toEqual([
      { coachId: JOSE, horas: ['18:00'] },
      { coachId: CAMI, horas: ['19:00', '20:00'] },
    ]);
  });

  it('al abrir, lo que vale en la primera fecha: un renglón por coach (F3·2)', () => {
    expect(eleccionEn(LUNES_TARDE, OPCIONES[0], COACHES)).toEqual({
      horas: [
        { hora: '18:00', coachId: JOSE },
        { hora: '19:00', coachId: JOSE },
        { hora: '20:00', coachId: JOSE },
      ],
      filas: [JOSE],
      desde: '2026-12-21',
    });
    // Las horas de una coach que ya no está en el equipo salen libres.
    expect(eleccionEn({ ...LUNES_TARDE, hoy: horas('otra', '18:00') }, OPCIONES[0], COACHES)).toEqual({ horas: [], filas: [], desde: '2026-12-21' });
  });

  it('tocar una hora: la mía se suelta; libre o de otra coach, pasa a este renglón', () => {
    const e = eleccionEn(LUNES_TARDE, OPCIONES[0], COACHES);
    expect(tocarHora(e, '20:00', JOSE).horas.map((h) => h.hora)).toEqual(['18:00', '19:00']);
    const conCami = agregarFila(e, CAMI);
    expect(filasDe(conCami)).toEqual([JOSE, CAMI]);
    const pasa = tocarHora(conCami, '20:00', CAMI);
    expect(pasa.horas).toEqual([
      { hora: '18:00', coachId: JOSE },
      { hora: '19:00', coachId: JOSE },
      { hora: '20:00', coachId: CAMI },
    ]);
    // El renglón de Cami se queda aunque se le quiten sus horas (no brinca mientras la hoja está abierta).
    expect(filasDe(tocarHora(pasa, '20:00', CAMI))).toEqual([JOSE, CAMI]);
    expect(etiquetaDeLaHora(pasa, '20:00', CAMI, COACHES)).toBe('8:00, Cami');
    expect(etiquetaDeLaHora(pasa, '20:00', JOSE, COACHES)).toBe('8:00, la da Cami');
    expect(etiquetaDeLaHora(pasa, '21:00', JOSE, COACHES)).toBe('9:00, libre');
  });

  it('hasta cuatro renglones: con cuatro ya no sale «Agregar» (F3·2)', () => {
    let e = eleccionEn(LUNES_TARDE, OPCIONES[0], COACHES);
    for (const id of [CAMI, ROSS]) e = agregarFila(e, id);
    expect(estaLleno(e)).toBe(false);
    e = agregarFila(e, ANDY);
    expect(estaLleno(e)).toBe(true);
    // Agregar a una que ya está no repite su renglón.
    expect(filasDe(agregarFila(e, CAMI))).toEqual([JOSE, CAMI, ROSS, ANDY]);
  });

  it('el botón: cambia algo, guarda o quita, desde la fecha elegida', () => {
    const e = eleccionEn(LUNES_TARDE, OPCIONES[0], COACHES);
    expect(botonDelTurno(LUNES_TARDE, e, HOY)).toEqual({ texto: 'Cambia algo primero', apagado: true });
    // Solo pasar una hora a otra coach ya es un cambio.
    expect(botonDelTurno(LUNES_TARDE, tocarHora(agregarFila(e, CAMI), '18:00', CAMI), HOY)).toEqual({ texto: 'Guardar desde el lun 21', apagado: false });
    expect(botonDelTurno(LUNES_TARDE, tocarHora(e, '21:00', JOSE), HOY).texto).toBe('Guardar desde el lun 21');
    expect(botonDelTurno(LUNES_TARDE, { ...e, horas: [], desde: OPCIONES[2] }, HOY)).toEqual({ texto: 'Quitar este turno desde el lun 4 ene', apagado: false });
    const nuevo: TurnoHorario = { weekday: 5, turno: 'tarde', hoy: [], cambios: [], marca: 'm2' };
    expect(botonDelTurno(nuevo, eleccionEn(nuevo, OPCIONES[0], COACHES), HOY)).toEqual({ texto: 'Cambia algo primero', apagado: true });
    expect(botonDelTurno(nuevo, agregarFila(eleccionEn(nuevo, OPCIONES[0], COACHES), CAMI), HOY)).toEqual({ texto: 'Cambia algo primero', apagado: true });
  });

  it('un cambio guardado para después: vale desde su fecha, la tarjeta lo dice y guardar antes lo quita', () => {
    const conCambio: TurnoHorario = { ...LUNES_TARDE, cambios: [{ desde: '2026-12-28', horas: horas(CAMI, '18:00', '19:00') }] };
    expect(baseEn(conCambio, '2026-12-21')).toEqual(LUNES_TARDE.hoy);
    expect(baseEn(conCambio, '2027-01-04')).toEqual(horas(CAMI, '18:00', '19:00'));
    expect(cambioGuardado(conCambio, HOY)).toBe('Cambia el lun 28');
    expect(cambioGuardado(LUNES_TARDE, HOY)).toBeNull();
    expect(botonDelTurno(conCambio, eleccionEn(conCambio, '2026-12-21', COACHES), HOY).apagado).toBe(false);
    expect(apoyoDelTurno(conCambio, eleccionEn(conCambio, '2026-12-21', COACHES), null, HOY)).toEqual(['También se quita el cambio que ya tenías para el lun 28.']);
    expect(apoyoDelTurno(conCambio, eleccionEn(conCambio, '2026-12-28', COACHES), null, HOY)).toEqual([]);
  });

  it('un turno sin clases con un cambio guardado, desde antes: quitar ese cambio', () => {
    const t: TurnoHorario = { weekday: 0, turno: 'tarde', hoy: [], cambios: [{ desde: '2026-12-28', horas: horas(CAMI, '18:00') }], marca: 'm3' };
    const e = eleccionEn(t, '2026-12-21', COACHES);
    expect(botonDelTurno(t, e, HOY)).toEqual({ texto: 'Quitar el cambio del lun 28', apagado: false });
    expect(apoyoDelTurno(t, e, null, HOY)).toEqual([]);
    expect(textoListo(t, e, HOY)).toBe('Listo. El lunes sigue sin clases en la tarde.');
    const dos = { ...t, cambios: [...t.cambios, { desde: '2027-01-04', horas: horas(JOSE, '18:00') }] };
    expect(botonDelTurno(dos, e, HOY)).toEqual({ texto: 'Quitar los cambios guardados', apagado: false });
    expect(apoyoDelTurno(dos, e, null, HOY)).toEqual(['También se quitan los cambios que ya tenías para el lun 28 y el lun 4 ene.']);
  });

  it('un cambio guardado de otro mes lleva su mes en la tarjeta', () => {
    const conCambio: TurnoHorario = { ...LUNES_TARDE, cambios: [{ desde: '2027-01-04', horas: horas(CAMI, '18:00') }] };
    expect(cambioGuardado(conCambio, HOY)).toBe('Cambia el lun 4 ene');
  });

  it('hoy con clases, sin clases desde el 21 y otra vez con clases desde el 28: quitar lo del 28 deja el 21 sin clases', () => {
    const t: TurnoHorario = { ...LUNES_TARDE, cambios: [{ desde: '2026-12-21', horas: [] }, { desde: '2026-12-28', horas: horas(CAMI, '18:00') }] };
    const sinNada = eleccionEn(t, '2026-12-21', COACHES);
    expect(sinNada.horas).toEqual([]);
    expect(botonDelTurno(t, sinNada, HOY).texto).toBe('Quitar el cambio del lun 28');
  });

  it('otra fecha: sin tocar nada trae lo de esa fecha; lo ya tocado se queda', () => {
    const conCambio: TurnoHorario = { ...LUNES_TARDE, cambios: [{ desde: '2026-12-28', horas: horas(CAMI, '18:00', '19:00') }] };
    const e = eleccionEn(conCambio, OPCIONES[0], COACHES);
    expect(conFecha(conCambio, e, OPCIONES[1], COACHES)).toEqual({
      horas: [
        { hora: '18:00', coachId: CAMI },
        { hora: '19:00', coachId: CAMI },
      ],
      filas: [CAMI],
      desde: '2026-12-28',
    });
    const tocada = tocarHora(e, '17:00', JOSE);
    expect(conFecha(conCambio, tocada, OPCIONES[1], COACHES)).toEqual({ ...tocada, desde: '2026-12-28' });
  });

  it('lo que se queda como está (duda 6): días que ya ven, clases con alumnas y días cerrados, con fecha y hora', () => {
    const e = eleccionEn(LUNES_TARDE, '2026-12-21', COACHES);
    const apoyo = (previa: Parameters<typeof apoyoDelTurno>[2]) => apoyoDelTurno(LUNES_TARDE, e, previa, HOY);
    expect(apoyo({ diasQueSeQuedan: ['2026-12-14'], seQuedan: [], cerrados: [] })).toEqual(['El lun 14 ya lo ven las alumnas: se queda igual. Cámbialo desde Clases.']);
    expect(apoyo({ diasQueSeQuedan: ['2026-12-28', '2027-01-04'], seQuedan: [], cerrados: [] })).toEqual([
      'El lun 28 y el lun 4 ene ya los ven las alumnas: se quedan igual. Cámbialos desde Clases.',
    ]);
    expect(apoyo({ diasQueSeQuedan: [], seQuedan: [{ classId: 'a', fecha: '2026-12-21', time: '18:00' }], cerrados: [] })).toEqual([
      'La del lun 21 a las 6:00 PM ya tiene alumnas: se queda igual. Cámbiala desde Clases.',
    ]);
    const cinco = ['2026-12-21', '2026-12-28', '2027-01-04', '2027-01-11', '2027-01-18'].map((fecha, k) => ({ classId: String(k), fecha, time: '18:00' }));
    expect(apoyo({ diasQueSeQuedan: [], seQuedan: cinco, cerrados: ['2026-12-21', '2026-12-28'] })).toEqual([
      'Las del lun 21 a las 6:00 PM, del lun 28 a las 6:00 PM, del lun 4 ene a las 6:00 PM y 2 más ya tienen alumnas: se quedan igual. Cámbialas desde Clases.',
      'El lun 21 y el lun 28 están cerrados: siguen cerrados y, si se vuelven a abrir, traen este horario.',
    ]);
    expect(apoyo({ diasQueSeQuedan: [], seQuedan: [], cerrados: [] })).toEqual([]);
  });

  it('en celular, un renglón: la consecuencia que más pesa, o ninguna (bloque 10, ELECCIONES-P10)', () => {
    const conCambio: TurnoHorario = { ...LUNES_TARDE, cambios: [{ desde: '2026-12-28', horas: horas(CAMI, '18:00', '19:00') }] };
    const e = eleccionEn(conCambio, '2026-12-21', COACHES);
    const uno = (previa: Parameters<typeof apoyoDelTurnoEnCelular>[2]) => apoyoDelTurnoEnCelular(conCambio, e, previa, HOY);
    const QUITA = 'También se quita el cambio que ya tenías para el lun 28.';
    const VEN = 'El lun 14 ya lo ven las alumnas: se queda igual. Cámbialo desde Clases.';
    const TIENE = 'La del lun 21 a las 6:00 PM ya tiene alumnas: se queda igual. Cámbiala desde Clases.';
    const CERRADO = 'El lun 21 está cerrado: sigue cerrado y, si se vuelve a abrir, trae este horario.';
    const clase = { classId: 'a', fecha: '2026-12-21', time: '18:00' };
    expect(apoyoDelTurnoEnCelular(LUNES_TARDE, eleccionEn(LUNES_TARDE, '2026-12-21', COACHES), null, HOY)).toBeNull();
    expect(uno(null)).toBe(QUITA);
    expect(uno({ diasQueSeQuedan: [], seQuedan: [], cerrados: ['2026-12-21'] })).toBe(CERRADO);
    expect(uno({ diasQueSeQuedan: ['2026-12-14'], seQuedan: [], cerrados: ['2026-12-21'] })).toBe(VEN);
    expect(uno({ diasQueSeQuedan: ['2026-12-14'], seQuedan: [clase], cerrados: ['2026-12-21'] })).toBe(TIENE);
    expect(apoyoDelTurno(conCambio, e, { diasQueSeQuedan: ['2026-12-14'], seQuedan: [clase], cerrados: ['2026-12-21'] }, HOY)).toEqual([QUITA, VEN, TIENE, CERRADO]);
  });

  it('el «Listo» (dibujo F3·2): «El miércoles en la mañana cambia desde el 16.»', () => {
    const e = eleccionEn(LUNES_TARDE, OPCIONES[0], COACHES);
    expect(textoListo(LUNES_TARDE, e, HOY)).toBe('Listo. El lunes en la tarde cambia desde el 21.');
    expect(textoListo(LUNES_TARDE, { ...e, horas: [] }, HOY)).toBe('Listo. El lunes en la tarde cambia desde el 21.');
    // De otro mes, con su mes (la regla de `fechaCorta`).
    expect(textoListo(LUNES_TARDE, { ...e, desde: OPCIONES[2] }, HOY)).toBe('Listo. El lunes en la tarde cambia desde el 4 ene.');
  });

  it('las horas de la hoja: las del dibujo y las que ya tiene, en orden', () => {
    expect(opcionesDeHora('tarde', ['18:00', '18:30'])).toEqual(['17:00', '18:00', '18:30', '19:00', '20:00', '21:00']);
  });

  it('cuántos días ven las alumnas (NDIAS, p3-linea.js:132)', () => {
    const abre = { valor: 7, hasta: '2026-12-16', marca: 'd' };
    expect(apoyoDeDias(abre, 7, HOY)).toEqual(['Hoy pueden reservar hasta el miércoles 16.']);
    expect(apoyoDeDias(abre, 8, HOY)).toEqual(['Con 8 días, reservan hasta el jueves 17.']);
    expect(apoyoDeDias(abre, 6, HOY)).toEqual(['Los días que ya ven se quedan abiertos.']);
    expect(apoyoDeDias(abre, 60, HOY)).toEqual(['Con 60 días, reservan hasta el domingo 7 de febrero.']);
    expect(apoyoDeDias({ valor: 30, hasta: '2027-01-08', marca: 'd' }, 30, HOY)).toEqual(['Hoy pueden reservar hasta el viernes 8 de enero.']);
    expect(botonDeDias(abre, 7)).toEqual({ texto: 'Cambia el número primero', apagado: true });
    expect(botonDeDias(abre, 1)).toEqual({ texto: 'Dejarlo en 1 día', apagado: false });
    expect(textoListoDias(30)).toBe('Listo. Las alumnas ya ven 30 días.');
  });
});
