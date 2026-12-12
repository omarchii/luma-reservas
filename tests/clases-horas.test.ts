import { describe, expect, it } from 'vitest';
import { HORAS_PARA_ABRIR } from '@/lib/booking/huecos';
import { studioInstant } from '@/lib/booking/time';
import { POR_QUE_NO, etiquetaDeTira, horaAlCentro, horasDeTira, pastilla, porQueNo, type HoraDeTira } from '@/lib/panel/clases/horas';

const DIA = '2026-12-10';
const enPie = (time: string, durationMinutes = 50) => ({ startsAt: studioInstant(DIA, time), durationMinutes });
const base = { fecha: DIA, duracion: 50, enPie: [], ahora: studioInstant('2026-12-09', '12:00'), cierraMinutos: 0 };
const tachadas = (horas: HoraDeTira[]) => Object.fromEntries(horas.filter((h) => !h.libre).map((h) => [h.time, h.porque]));

describe('la tira de horas (bloque 8, punto 8)', () => {
  it('las 16 horas en punto de 6:00 AM a 9:00 PM, en orden; sin clases ni reloj, todas libres', () => {
    const horas = horasDeTira(base);
    expect(horas.map((h) => h.time)).toEqual(HORAS_PARA_ABRIR);
    expect(horas).toHaveLength(16);
    expect(horas.every((h) => h.libre && h.porque === null)).toBe(true);
  });

  it('tacha con «ya hay clase» las horas en que la clase se encimaría con otra en pie', () => {
    // Una de 50 min a las 9:00 ocupa las 9:00; una de 90 a las 18:30 se encima con las 18:00, las 19:00 y no con las 20:00.
    const horas = horasDeTira({ ...base, enPie: [enPie('09:00'), enPie('18:30', 90)] });
    expect(tachadas(horas)).toEqual({ '09:00': 'hay_clase', '18:00': 'hay_clase', '19:00': 'hay_clase' });
  });

  it('tacha con «ya pasó» las que ya pasaron y las que ya cerraron su reserva (la regla de «Agregar una clase»)', () => {
    const ahora = studioInstant(DIA, '09:30');
    expect(tachadas(horasDeTira({ ...base, ahora }))).toEqual({ '06:00': 'paso', '07:00': 'paso', '08:00': 'paso', '09:00': 'paso' });
    // Con 60 minutos de cierre, a las 9:30 ya cerró también la de las 10:00.
    expect(tachadas(horasDeTira({ ...base, ahora, cierraMinutos: 60 }))['10:00']).toBe('paso');
    expect(tachadas(horasDeTira({ ...base, ahora, cierraMinutos: 60 }))['11:00']).toBeUndefined();
  });

  it('una que ya pasó y tenía clase dice «ya pasó»', () => {
    const horas = horasDeTira({ ...base, enPie: [enPie('08:00')], ahora: studioInstant(DIA, '12:00') });
    expect(horas.find((h) => h.time === '08:00')?.porque).toBe('paso');
  });

  it('al mover, la hora que la clase tiene hoy va tachada con su motivo, aunque ya hubiera pasado', () => {
    const horas = horasDeTira({ ...base, laDeHoy: '19:00' });
    expect(tachadas(horas)).toEqual({ '19:00': 'la_de_hoy' });
  });

  it('suma las que el servidor rechazó después de leer: tomadas (otra clase) y pasadas (ya pasó o ya cerró)', () => {
    const horas = horasDeTira({ ...base, tomadas: new Set(['12:00']), pasadas: new Set(['13:00']) });
    expect(tachadas(horas)).toEqual({ '12:00': 'hay_clase', '13:00': 'paso' });
  });

  it('el motivo, para el ratón y el lector de pantalla', () => {
    expect(POR_QUE_NO).toEqual({ hay_clase: 'ya hay clase', paso: 'ya pasó', la_de_hoy: 'es la hora que tiene hoy' });
    expect(porQueNo({ time: '19:00', libre: true, porque: null })).toBeNull();
    expect(porQueNo({ time: '19:00', libre: false, porque: 'la_de_hoy' })).toBe('es la hora que tiene hoy');
    expect(etiquetaDeTira({ time: '19:00', libre: true, porque: null })).toBe('7:00 PM');
    expect(etiquetaDeTira({ time: '08:00', libre: false, porque: 'paso' })).toBe('8:00 AM, ya pasó');
    expect(etiquetaDeTira({ time: '12:00', libre: false, porque: 'hay_clase' })).toBe('12:00 PM, ya hay clase');
  });

  it('la pastilla: AM o PM arriba y la hora abajo, como `timeLabel`', () => {
    expect(pastilla('06:00')).toEqual({ arriba: 'AM', abajo: '6:00' });
    expect(pastilla('12:00')).toEqual({ arriba: 'PM', abajo: '12:00' });
    expect(pastilla('19:00')).toEqual({ arriba: 'PM', abajo: '7:00' });
    expect(pastilla('21:00')).toEqual({ arriba: 'PM', abajo: '9:00' });
  });
});

describe('dónde abre la tira sin hora elegida (bloque 8, vuelta 3)', () => {
  it('con elegida, la elegida; si no, la que pide la hoja; si no, la primera que se puede', () => {
    const horas = horasDeTira({ ...base, enPie: [enPie('06:00'), enPie('07:00')] });
    expect(horaAlCentro(horas, '19:00', '08:00')).toBe('19:00');
    expect(horaAlCentro(horas, null, '08:00')).toBe('08:00');
    expect(horaAlCentro(horas, null, null)).toBe('08:00');
    expect(horaAlCentro(horas, null)).toBe('08:00');
  });

  it('al mover, la hora que la clase tiene hoy, aunque vaya tachada', () => {
    const horas = horasDeTira({ ...base, laDeHoy: '19:00' });
    expect(horas.find((h) => h.time === '19:00')?.libre).toBe(false);
    expect(horaAlCentro(horas, null, '19:00')).toBe('19:00');
  });

  it('agregar hoy sin hora de siempre libre: la primera que se puede, no las 6:00 AM que ya pasaron', () => {
    const horas = horasDeTira({ ...base, fecha: '2026-12-09', ahora: studioInstant('2026-12-09', '09:30') });
    expect(horaAlCentro(horas, null, null)).toBe('10:00');
  });

  it('sin ninguna que se pueda, ninguna', () => {
    const horas = horasDeTira({ ...base, fecha: '2026-12-09', ahora: studioInstant('2026-12-09', '22:00') });
    expect(horaAlCentro(horas, null, null)).toBeNull();
  });
});
