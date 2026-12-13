import { describe, expect, it } from 'vitest';
import { addDays, dayLabelShort, dayMonth, daysBetween, isRealDate, laHora, laOLas, studioDate, studioInstant, studioTime, timeLabel, unAnoDespues, weekdayOf } from '@/lib/booking/time';

describe('la hora del estudio', () => {
  it('un instante se lee en el día y la hora de Cancún', () => {
    // 04:30 UTC del 26 son las 23:30 del 25 en Cancún.
    const d = new Date('2026-11-26T04:30:00Z');
    expect(studioDate(d)).toBe('2026-11-25');
    expect(studioTime(d)).toBe('23:30');
  });

  it('una fecha y hora de Cancún dan su instante, en invierno y en verano', () => {
    for (const date of ['2026-01-15', '2026-07-15', '2026-11-25']) {
      const d = studioInstant(date, '07:00');
      expect(studioDate(d)).toBe(date);
      expect(studioTime(d)).toBe('07:00');
    }
  });

  it('suma y resta días de calendario', () => {
    expect(addDays('2026-11-23', 30)).toBe('2026-12-23');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(daysBetween('2026-11-26', '2026-12-02')).toBe(6);
    expect(daysBetween('2026-12-02', '2026-11-26')).toBe(-6);
  });
  it('el mismo día un año después; del 29 de febrero, el 28', () => {
    expect(unAnoDespues('2026-12-12')).toBe('2027-12-12');
    expect(unAnoDespues('2027-02-28')).toBe('2028-02-28');
    expect(unAnoDespues('2028-02-29')).toBe('2029-02-28');
    expect(unAnoDespues('2026-12-31')).toBe('2027-12-31');
  });

  it('el día de la semana empieza en lunes', () => {
    expect(weekdayOf('2026-11-23')).toBe(0); // lunes
    expect(weekdayOf('2026-11-28')).toBe(5); // sábado
    expect(weekdayOf('2026-11-29')).toBe(6); // domingo
  });

  it('escribe horas y fechas como el prototipo', () => {
    expect(timeLabel('07:00')).toBe('7:00 AM');
    expect(timeLabel('18:00')).toBe('6:00 PM');
    expect(timeLabel('12:30')).toBe('12:30 PM');
    expect(timeLabel('00:05')).toBe('12:05 AM');
    expect(dayLabelShort('2026-11-23')).toBe('Lun 23 nov');
    expect(dayMonth('2026-12-15')).toBe('15 dic');
  });

  it('la hora con su artículo: «la 1:00» en la mañana y en la tarde, «las» las demás', () => {
    expect(laHora('13:00')).toBe('la 1:00 PM');
    expect(laHora('01:30')).toBe('la 1:30 AM');
    expect(laHora('09:30')).toBe('las 9:30 AM');
    expect(laHora('12:00')).toBe('las 12:00 PM');
    expect(laHora('00:15')).toBe('las 12:15 AM');
    expect(laOLas('11:00')).toBe('las');
  });

  it('las orillas: medianoche, mediodía, fin del día, año bisiesto y enero', () => {
    expect(studioTime(studioInstant('2026-11-25', '00:00'))).toBe('00:00');
    expect(studioDate(studioInstant('2026-11-25', '00:00'))).toBe('2026-11-25');
    expect(timeLabel('12:00')).toBe('12:00 PM');
    expect(timeLabel('23:59')).toBe('11:59 PM');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2028-02-29', 1)).toBe('2028-03-01');
    expect(dayLabelShort('2027-01-04')).toBe('Lun 4 ene');
    expect(dayMonth('2027-01-01')).toBe('1 ene');
  });
});

describe('una fecha escrita', () => {
  it('vale si es un día que existe, escrito como 2026-12-01', () => {
    for (const ok of ['2026-12-01', '2028-02-29', '2026-01-31']) expect(isRealDate(ok)).toBe(true);
    for (const bad of ['2026-02-30', '2027-02-29', '2026-13-01', '2026-12-1', '01-12-2026', '2026-12-01T00:00', '', 'mañana']) expect(isRealDate(bad)).toBe(false);
  });
});
