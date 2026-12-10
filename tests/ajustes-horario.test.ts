import { describe, expect, it } from 'vitest';
import {
  alternarHora,
  apoyoDeDias,
  apoyoDelTurno,
  baseEn,
  botonDeDias,
  botonDelTurno,
  cambioGuardado,
  conFecha,
  diasVisibles,
  eleccionEn,
  fechaCorta,
  horasCortas,
  horasLargas,
  hoyDelTurno,
  opcionesDeHora,
  textoListo,
  textoListoDias,
} from '@/app/panel/ajustes/horario/logica';
import type { CoachView } from '@/lib/alumna/horario';
import type { HoraDelTurno, TurnoHorario } from '@/lib/equipo/horario';

const JOSE = 'c-jose';
const CAMI = 'c-cami';
const COACHES: CoachView[] = [
  { id: JOSE, name: 'José', short: 'José', first: 'José', photo: null },
  { id: CAMI, name: 'Cami', short: 'Cami', first: 'Cami', photo: null },
];
const horas = (coachId: string, ...times: string[]): HoraDelTurno[] => times.map((time) => ({ time, coachId, durationMinutes: 50 }));
const LUNES_TARDE: TurnoHorario = { weekday: 0, turno: 'tarde', hoy: horas(JOSE, '18:00', '19:00', '20:00'), cambios: [], marca: 'm1' };
const OPCIONES = ['2026-12-21', '2026-12-28', '2027-01-04'];

describe('el horario de siempre (C2)', () => {
  it('las horas y las fechas como en el dibujo (hsTxt y hsCorto)', () => {
    expect(horasLargas(['18:00', '19:00', '20:00'])).toBe('6:00, 7:00 y 8:00 PM');
    expect(horasCortas(['08:00', '09:00', '10:00'])).toBe('8, 9 y 10 AM');
    expect(horasCortas(['08:30'])).toBe('8:30 AM');
    expect(horasLargas(['11:00', '12:00'])).toBe('11:00 AM y 12:00 PM');
    expect(fechaCorta('2026-12-21')).toBe('Lun 21');
  });

  it('lunes a sábado; el domingo solo si tiene clases (duda nueva: el domingo)', () => {
    expect(diasVisibles({ turnos: [LUNES_TARDE] })).toEqual([0, 1, 2, 3, 4, 5]);
    expect(diasVisibles({ turnos: [{ ...LUNES_TARDE, weekday: 6 }] })).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  it('al abrir, lo que vale en la primera fecha; bajo el título, lo de hoy', () => {
    expect(eleccionEn(LUNES_TARDE, OPCIONES[0], COACHES)).toEqual({ coachId: JOSE, horas: ['18:00', '19:00', '20:00'], desde: '2026-12-21' });
    expect(hoyDelTurno(LUNES_TARDE, COACHES)).toBe('Hoy: José · 6:00, 7:00 y 8:00 PM');
    expect(hoyDelTurno({ ...LUNES_TARDE, hoy: [] }, COACHES)).toBe('Hoy no hay clases en este turno.');
    // Una coach que ya no está en el equipo no queda elegida.
    expect(eleccionEn({ ...LUNES_TARDE, hoy: horas('otra', '18:00') }, OPCIONES[0], COACHES).coachId).toBeNull();
  });

  it('el botón: elige, cambia algo, guarda o quita, desde la fecha elegida', () => {
    const e = eleccionEn(LUNES_TARDE, OPCIONES[0], COACHES);
    expect(botonDelTurno(LUNES_TARDE, e)).toEqual({ texto: 'Cambia algo primero', apagado: true });
    expect(botonDelTurno(LUNES_TARDE, { ...e, coachId: CAMI })).toEqual({ texto: 'Guardar desde el lun 21', apagado: false });
    expect(botonDelTurno(LUNES_TARDE, { ...e, horas: alternarHora(e.horas, '21:00') }).texto).toBe('Guardar desde el lun 21');
    expect(botonDelTurno(LUNES_TARDE, { ...e, horas: [], desde: OPCIONES[2] })).toEqual({ texto: 'Quitar este turno desde el lun 4', apagado: false });
    const nuevo: TurnoHorario = { weekday: 5, turno: 'tarde', hoy: [], cambios: [], marca: 'm2' };
    expect(botonDelTurno(nuevo, eleccionEn(nuevo, OPCIONES[0], COACHES))).toEqual({ texto: 'Elige quién da la clase', apagado: true });
    expect(botonDelTurno(nuevo, { coachId: CAMI, horas: [], desde: OPCIONES[0] })).toEqual({ texto: 'Cambia algo primero', apagado: true });
  });

  it('un cambio guardado para después: vale desde su fecha, la tarjeta lo dice y guardar antes lo quita', () => {
    const conCambio: TurnoHorario = { ...LUNES_TARDE, cambios: [{ desde: '2026-12-28', horas: horas(CAMI, '18:00', '19:00') }] };
    expect(baseEn(conCambio, '2026-12-21')).toEqual(LUNES_TARDE.hoy);
    expect(baseEn(conCambio, '2027-01-04')).toEqual(horas(CAMI, '18:00', '19:00'));
    expect(cambioGuardado(conCambio)).toBe('Cambia el lun 28');
    expect(cambioGuardado(LUNES_TARDE)).toBeNull();
    // Igual a lo de hoy desde el 21, pero quita el cambio del 28: sí cambia algo.
    expect(botonDelTurno(conCambio, eleccionEn(conCambio, '2026-12-21', COACHES)).apagado).toBe(false);
    expect(apoyoDelTurno(conCambio, '2026-12-21', null)).toEqual(['También se quita el cambio que ya tenías para el lun 28 dic.']);
    expect(apoyoDelTurno(conCambio, '2026-12-28', null)).toEqual([]);
  });

  it('otra fecha: sin tocar nada trae lo de esa fecha; lo ya tocado se queda', () => {
    const conCambio: TurnoHorario = { ...LUNES_TARDE, cambios: [{ desde: '2026-12-28', horas: horas(CAMI, '18:00', '19:00') }] };
    const e = eleccionEn(conCambio, OPCIONES[0], COACHES);
    expect(conFecha(conCambio, e, OPCIONES[1], COACHES)).toEqual({ coachId: CAMI, horas: ['18:00', '19:00'], desde: '2026-12-28' });
    expect(conFecha(conCambio, { ...e, horas: ['17:00'] }, OPCIONES[1], COACHES)).toEqual({ coachId: JOSE, horas: ['17:00'], desde: '2026-12-28' });
  });

  it('lo que se queda como está (duda 6): días que ya ven, clases con alumnas y días cerrados, con fecha y hora', () => {
    expect(apoyoDelTurno(LUNES_TARDE, '2026-12-21', { diasQueSeQuedan: ['2026-12-14'], seQuedan: [], cerrados: [] })).toEqual([
      'El lun 14 dic ya lo ven las alumnas: se queda como está; cámbialo desde Clases.',
    ]);
    expect(apoyoDelTurno(LUNES_TARDE, '2026-12-21', { diasQueSeQuedan: [], seQuedan: [{ classId: 'a', fecha: '2026-12-21', time: '18:00' }], cerrados: [] })).toEqual([
      'La clase del lun 21 dic a las 6:00 PM ya tiene alumnas: se queda como está; cámbiala desde Clases.',
    ]);
    const cinco = ['2026-12-21', '2026-12-28', '2027-01-04', '2027-01-11', '2027-01-18'].map((fecha, i) => ({ classId: String(i), fecha, time: '18:00' }));
    expect(apoyoDelTurno(LUNES_TARDE, '2026-12-21', { diasQueSeQuedan: [], seQuedan: cinco, cerrados: ['2026-12-21', '2026-12-28'] })).toEqual([
      'Las clases del lun 21 dic a las 6:00 PM, del lun 28 dic a las 6:00 PM, del lun 4 ene a las 6:00 PM y 2 más ya tienen alumnas: se quedan como están; cámbialas desde Clases.',
      'El lun 21 dic y el lun 28 dic están cerrados: siguen cerrados y, si se vuelven a abrir, traen este horario.',
    ]);
    // Nada que decir: ningún renglón (D-54).
    expect(apoyoDelTurno(LUNES_TARDE, '2026-12-21', { diasQueSeQuedan: [], seQuedan: [], cerrados: [] })).toEqual([]);
  });

  it('el «Listo» (p3-linea.js:139)', () => {
    const e = eleccionEn(LUNES_TARDE, OPCIONES[0], COACHES);
    expect(textoListo(LUNES_TARDE, e, COACHES)).toBe('Listo. Desde el lun 21, José da el lunes en la tarde.');
    expect(textoListo(LUNES_TARDE, { ...e, horas: [] }, COACHES)).toBe('Listo. Desde el lun 21, el lunes ya no tiene clases en la tarde.');
  });

  it('las horas de la hoja: las del dibujo y las que ya tiene, en orden', () => {
    expect(opcionesDeHora('tarde', ['18:00', '18:30'])).toEqual(['17:00', '18:00', '18:30', '19:00', '20:00', '21:00']);
    expect(alternarHora(['18:00'], '17:00')).toEqual(['17:00', '18:00']);
    expect(alternarHora(['17:00', '18:00'], '17:00')).toEqual(['18:00']);
  });

  it('cuántos días ven las alumnas (NDIAS, p3-linea.js:132)', () => {
    // `hasta` como lo da `leerHorario`: hoy + valor (hoy, el 9 de diciembre).
    const abre = { valor: 7, hasta: '2026-12-16', marca: 'd' };
    expect(apoyoDeDias(abre, 7)).toEqual(['Hoy pueden reservar hasta el miércoles 16.']);
    expect(apoyoDeDias(abre, 8)).toEqual(['Con 8 días, reservan hasta el jueves 17.']);
    expect(apoyoDeDias(abre, 6)).toEqual(['Con 6 días, reservan hasta el martes 15.', 'Los días que ya ven se quedan abiertos.']);
    expect(botonDeDias(abre, 7)).toEqual({ texto: 'Cambia el número primero', apagado: true });
    expect(botonDeDias(abre, 1)).toEqual({ texto: 'Dejarlo en 1 día', apagado: false });
    expect(textoListoDias(30)).toBe('Listo. Las alumnas ya ven 30 días.');
  });
});
