import { describe, expect, it } from 'vitest';
import { addTurno, daysLabel, daysLike, hoursLabel, normalizeRows, readWeek, rowsFromWeek, timeOptions, validTurnos, type Semana, type Turno } from '@/lib/settings/hours';
import { SETTING_SCHEMAS } from '@/lib/settings/schemas';

const dia: Turno[] = [
  ['06:00', '11:00'],
  ['17:00', '22:00'],
];
const semana = (): Semana => [dia, dia, dia, dia, dia, dia, []];

describe('texto del horario', () => {
  it('los días llevan mayúscula inicial; la «a» y la «y», no', () => {
    expect(daysLabel([0, 1, 2, 3, 4, 5])).toBe('Lunes a Sábado');
    expect(daysLabel([5, 6])).toBe('Sábado y Domingo');
    expect(daysLabel([2])).toBe('Miércoles');
    expect(daysLabel([0, 2, 4])).toBe('Lun, Mié y Vie');
    expect(daysLabel([0, 1, 2, 3, 4, 5, 6])).toBe('Todos los Días');
  });

  it('las horas, como se leen hoy en la página', () => {
    expect(hoursLabel(dia)).toBe('6AM - 11AM · 5PM - 10PM');
    expect(hoursLabel([['09:30', '12:00']])).toBe('9:30AM - 12PM');
    expect(hoursLabel([['20:00', '24:00']])).toBe('8PM - 12AM');
    expect(hoursLabel([])).toBe('Cerrado');
  });

  it('junta los días con las mismas horas aunque no sean seguidos, y los cerrados van al final', () => {
    const w = semana();
    w[0] = [];
    w[2] = [['07:00', '12:00']];
    w[4] = [['07:00', '12:00']];
    expect(rowsFromWeek(w).map((r) => `${r.dias}: ${r.horas}`)).toEqual(['Mar, Jue y Sáb: 6AM - 11AM · 5PM - 10PM', 'Miércoles y Viernes: 7AM - 12PM', 'Lunes y Domingo: Cerrado']);
  });
});

describe('readWeek y normalizeRows', () => {
  it('convierte el horario de hoy, escrito a mano', () => {
    const rows = [
      { dias: 'Lunes a sábado', horas: '6AM - 11AM · 5PM - 10PM' },
      { dias: 'Domingo', horas: 'Cerrado' },
    ];
    expect(readWeek(rows)).toEqual({ week: semana(), complete: true });
    expect(normalizeRows(rows)).toEqual([
      { dias: 'Lunes a Sábado', horas: '6AM - 11AM · 5PM - 10PM', semana: [0, 1, 2, 3, 4, 5], turnos: dia },
      { dias: 'Domingo', horas: 'Cerrado', semana: [6], turnos: [] },
    ]);
  });

  it('normalizar dos veces da lo mismo', () => {
    const once = normalizeRows([{ dias: 'Lun, Mié y Vie', horas: '7:30AM - 9AM' }]);
    expect(normalizeRows(once)).toEqual(once);
  });

  it('el texto sale de los días y horas, no de lo que manden', () => {
    expect(normalizeRows([{ dias: 'Nunca', horas: 'Mentira', semana: [0, 1, 2, 3, 4, 5, 6], turnos: [['08:00', '09:00']] }])).toEqual([
      { dias: 'Todos los Días', horas: '8AM - 9AM', semana: [0, 1, 2, 3, 4, 5, 6], turnos: [['08:00', '09:00']] },
    ]);
  });

  it('lo que no se entiende se queda como texto, sin días ni horas', () => {
    expect(normalizeRows([{ dias: 'Casi siempre', horas: 'temprano', semana: [9], turnos: [] }])).toEqual([{ dias: 'Casi siempre', horas: 'temprano' }]);
  });

  it('un día en dos renglones no se entiende', () => {
    expect(readWeek([{ dias: 'Lunes a martes', horas: '6AM - 7AM' }, { dias: 'Martes', horas: 'Cerrado' }]).complete).toBe(false);
  });

  it('lee lo que sí se entiende aunque falte un renglón', () => {
    const r = readWeek([{ dias: 'Lunes', horas: '6AM - 7AM' }, { dias: 'Otro', horas: 'x' }]);
    expect(r.complete).toBe(false);
    expect(r.week[0]).toEqual([['06:00', '07:00']]);
  });

  it('las horas imposibles no pasan', () => {
    for (const horas of ['6:75AM - 7AM', '13PM - 2PM', '0AM - 2AM', '6AM - 5AM', '11AM - 11AM', '6AM - 10AM · 9AM - 11AM']) expect(readWeek([{ dias: 'Lunes', horas }]).complete, horas).toBe(false);
  });
});

describe('validTurnos', () => {
  it('acepta dos turnos en orden y rechaza lo demás', () => {
    expect(validTurnos(dia)).toBe(true);
    expect(validTurnos([])).toBe(true);
    expect(validTurnos([dia[1], dia[0]])).toBe(false);
    expect(validTurnos([['06:00', '25:00']])).toBe(false);
    expect(validTurnos([['06:00']])).toBe(false);
    expect(validTurnos([...dia, ['23:00', '23:30']])).toBe(false);
    expect(validTurnos('x')).toBe(false);
  });
});

describe('el esquema del horario', () => {
  it('guarda con días y horas, y acepta siete días distintos', () => {
    const w = Array.from({ length: 7 }, (_, d): Turno[] => [[`0${d + 1}:30`, '11:30'], ['17:30', `2${Math.min(d, 3)}:30`]]);
    const r = SETTING_SCHEMAS.horario.safeParse({ renglones: rowsFromWeek(w) });
    expect(r.success && r.data.renglones).toEqual(rowsFromWeek(w));
  });

  it('el texto más largo que se puede armar cabe', () => {
    const t: Turno[] = [['10:30', '11:30'], ['17:30', '22:30']];
    const w: Semana = [t, t, t, [], t, t, t];
    expect(SETTING_SCHEMAS.horario.safeParse({ renglones: rowsFromWeek(w) }).success).toBe(true);
  });
});

describe('la ventana', () => {
  it('marca los días que tenían las mismas horas', () => {
    const w = semana();
    w[2] = [['06:00', '10:00']];
    expect(daysLike(w, 2, dia)).toEqual([0, 1, 3, 4, 5]);
  });

  it('ofrece horas cada 30 minutos sin encimarse', () => {
    const abre = timeOptions(dia, 1, 0);
    expect(abre[0]).toBe('11:30');
    expect(abre[abre.length - 1]).toBe('21:30');
    const cierra = timeOptions(dia, 0, 1);
    expect(cierra[0]).toBe('06:30');
    expect(cierra[cierra.length - 1]).toBe('16:30');
    expect(timeOptions([['06:15', '11:00']], 0, 0)).toContain('06:15');
    expect(timeOptions([['20:00', '24:00']], 0, 1)).toContain('24:00');
  });

  it('el segundo turno empieza una hora después', () => {
    expect(addTurno([['06:00', '11:00']])).toEqual([['06:00', '11:00'], ['12:00', '14:00']]);
    expect(addTurno([['06:00', '23:00']])).toBeNull();
    expect(addTurno(dia)).toBeNull();
  });
});
