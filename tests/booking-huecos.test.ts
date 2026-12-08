import { describe, expect, it } from 'vitest';
import { cabeEnAtencion, huecosDelDia } from '@/lib/booking/huecos';
import { studioInstant } from '@/lib/booking/time';
import type { Turno as TurnoAtencion } from '@/lib/settings/hours';

const DIA = '2026-11-27';
const TURNOS: TurnoAtencion[] = [['06:00', '11:00'], ['17:00', '22:00']];
const clase = (time: string, durationMinutes = 50) => ({ startsAt: studioInstant(DIA, time), durationMinutes });

describe('huecosDelDia', () => {
  it('sin clases: cada hora en punto en la que cabe una clase entera antes de cerrar', () => {
    expect(huecosDelDia(TURNOS, [], DIA, 50)).toEqual(['06:00', '07:00', '08:00', '09:00', '10:00', '17:00', '18:00', '19:00', '20:00', '21:00']);
  });

  it('quita las horas que se enciman con una clase en pie (un solo salón)', () => {
    // 18:30 a 19:20 tapa las 18:00 (hasta las 18:50) y las 19:00.
    expect(huecosDelDia(TURNOS, [clase('08:00'), clase('18:30')], DIA, 50)).toEqual(['06:00', '07:00', '09:00', '10:00', '17:00', '20:00', '21:00']);
    // Una que acaba justo a las 8:00 deja libre las 8:00.
    expect(huecosDelDia(TURNOS, [clase('07:10')], DIA, 50)).toEqual(['06:00', '08:00', '09:00', '10:00', '17:00', '18:00', '19:00', '20:00', '21:00']);
  });

  it('con otra duración cambia lo que cabe antes de cerrar', () => {
    expect(huecosDelDia(TURNOS, [], DIA, 90)).toEqual(['06:00', '07:00', '08:00', '09:00', '17:00', '18:00', '19:00', '20:00']);
  });

  it('un turno que no empieza en punto, uno que cierra a medianoche y un día cerrado', () => {
    expect(huecosDelDia([['06:30', '09:00']], [], DIA, 50)).toEqual(['07:00', '08:00']);
    expect(huecosDelDia([['22:00', '24:00']], [], DIA, 50)).toEqual(['22:00', '23:00']);
    expect(huecosDelDia([], [], DIA, 50)).toEqual([]);
  });
});

describe('cabeEnAtencion', () => {
  it('cabe si empieza dentro de un turno y acaba antes de que cierre', () => {
    expect(cabeEnAtencion(TURNOS, '10:10', 50)).toBe(true);
    expect(cabeEnAtencion(TURNOS, '10:11', 50)).toBe(false);
    expect(cabeEnAtencion(TURNOS, '05:59', 50)).toBe(false);
    expect(cabeEnAtencion(TURNOS, '12:00', 50)).toBe(false);
    expect(cabeEnAtencion([['22:00', '24:00']], '23:10', 50)).toBe(true);
    expect(cabeEnAtencion([], '08:00', 50)).toBe(false);
  });
});
