import { describe, expect, it } from 'vitest';
import { FUERA_DE_HORA, HORAS_PARA_ABRIR, chocaEnElDia, esHoraParaAbrir, horasDeSiempre, huecosDelDia } from '@/lib/booking/huecos';
import { studioInstant } from '@/lib/booking/time';

const DIA = '2026-11-27';
/** Las horas de siempre de prueba: dos en la mañana y tres en la tarde. */
const SIEMPRE = ['08:00', '09:00', '18:00', '19:00', '20:00'];
const clase = (time: string, durationMinutes = 50) => ({ startsAt: studioInstant(DIA, time), durationMinutes });

describe('las horas para abrir una clase (D-50)', () => {
  it('en punto, de 6:00 AM a 9:00 PM', () => {
    expect(HORAS_PARA_ABRIR).toEqual(['06:00', '07:00', '08:00', '09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00', '18:00', '19:00', '20:00', '21:00']);
    for (const t of ['06:00', '13:00', '21:00']) expect(esHoraParaAbrir(t)).toBe(true);
    for (const t of ['05:00', '22:00', '18:30', '6:00', '']) expect(esHoraParaAbrir(t)).toBe(false);
    expect(FUERA_DE_HORA).toBe('Elige una hora en punto de 6:00 AM a 9:00 PM.');
  });
});

describe('chocaEnElDia', () => {
  it('se encima si las dos clases comparten algún minuto; acabar justo cuando la otra empieza no choca', () => {
    expect(chocaEnElDia([clase('18:30')], DIA, '18:00', 50)).toBe(true);
    expect(chocaEnElDia([clase('18:30')], DIA, '19:00', 50)).toBe(true);
    expect(chocaEnElDia([clase('07:10')], DIA, '08:00', 50)).toBe(false);
    expect(chocaEnElDia([clase('19:00')], DIA, '18:00', 60)).toBe(false);
    expect(chocaEnElDia([clase('19:00')], DIA, '18:00', 61)).toBe(true);
    expect(chocaEnElDia([], DIA, '18:00', 50)).toBe(false);
  });
});

describe('horasDeSiempre (lectura 3)', () => {
  const semana = new Map([
    ['2026-11-23', [{ startTime: '18:00' }, { startTime: '08:00' }]],
    ['2026-11-24', [{ startTime: '09:00' }, { startTime: '18:00' }]],
    ['2026-11-29', []],
  ]);
  it('las de su día; si ese día no trae ninguna, las de toda la semana, sin repetir y en orden', () => {
    expect(horasDeSiempre(semana, '2026-11-24')).toEqual(['09:00', '18:00']);
    expect(horasDeSiempre(semana, '2026-11-23')).toEqual(['08:00', '18:00']);
    expect(horasDeSiempre(semana, '2026-11-29')).toEqual(['08:00', '09:00', '18:00']);
    expect(horasDeSiempre(new Map(), '2026-11-29')).toEqual([]);
  });
});

describe('huecosDelDia', () => {
  it('sin clases: todas las horas de siempre', () => {
    expect(huecosDelDia(SIEMPRE, [], DIA, 50)).toEqual(SIEMPRE);
  });

  it('quita las que ya tienen clase o se encimarían con una (un solo salón)', () => {
    // 18:30 a 19:20 tapa las 18:00 (hasta las 18:50) y las 19:00.
    expect(huecosDelDia(SIEMPRE, [clase('08:00'), clase('18:30')], DIA, 50)).toEqual(['09:00', '20:00']);
    // Una que acaba justo a las 8:00 deja libre las 8:00.
    expect(huecosDelDia(SIEMPRE, [clase('07:10')], DIA, 50)).toEqual(SIEMPRE);
  });

  it('con otra duración cambia lo que se encima', () => {
    // De 90 minutos, la de las 18:00 acabaría a las 19:30 y se encimaría con la de las 19:00.
    expect(huecosDelDia(SIEMPRE, [clase('19:00')], DIA, 90)).toEqual(['08:00', '09:00', '20:00']);
  });

  it('una hora de siempre que no es en punto o cae fuera de 6:00 AM a 9:00 PM no es hueco: ahí no se abre', () => {
    expect(huecosDelDia(['05:00', '07:30', '08:00', '21:00', '22:00'], [], DIA, 50)).toEqual(['08:00', '21:00']);
  });
});
