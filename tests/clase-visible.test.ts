import { describe, expect, it } from 'vitest';
import { assertBookable } from '@/lib/booking/book';
import { bookingWindow, claseVisible } from '@/lib/booking/decide';
import { DEFAULT_BOOKING_RULES } from '@/lib/booking/rules';
import { studioInstant } from '@/lib/booking/time';

/* F1 (spec §4): la alumna reserva una clase si ve su día o si la clase se abrió sola. */

const R = { ...DEFAULT_BOOKING_RULES, abreDias: 7, cierraMinutos: 0 };
const HOY = '2026-11-23'; // lunes: ve hasta el 30 nov
const NOW = studioInstant(HOY, '10:00');
const LEJOS = '2026-12-03';
const NINGUNO: ReadonlySet<string> = new Set();

describe('claseVisible', () => {
  it('ve la clase si ve su día o si se abrió sola', () => {
    expect(claseVisible('2026-11-30', HOY, R, NINGUNO, false)).toBe(true);
    expect(claseVisible(LEJOS, HOY, R, NINGUNO, false)).toBe(false);
    expect(claseVisible(LEJOS, HOY, R, NINGUNO, true)).toBe(true);
    expect(claseVisible(LEJOS, HOY, R, new Set([LEJOS]), false)).toBe(true);
  });
});

describe('bookingWindow con la clase abierta sola', () => {
  it('sin el quinto argumento, como antes', () => {
    expect(bookingWindow(studioInstant(LEJOS, '18:00'), NOW, R, NINGUNO)).toBe('aun_no');
  });
  it('abierta sola: abierta; lo cerrado sigue cerrado', () => {
    expect(bookingWindow(studioInstant(LEJOS, '18:00'), NOW, R, NINGUNO, true)).toBe('abierta');
    expect(bookingWindow(studioInstant(HOY, '10:00'), NOW, R, NINGUNO, true)).toBe('cerrada');
  });
});

describe('assertBookable lee la clase', () => {
  const cls = { status: 'programada', startsAt: studioInstant(LEJOS, '18:00'), durationMinutes: 50 };
  it('la abierta sola se reserva; otra de ese día, no', () => {
    expect(() => assertBookable({ ...cls, abiertaSolaAt: null }, NOW, R, NINGUNO)).toThrow('Esta clase se abre 7 días antes.');
    expect(() => assertBookable({ ...cls, abiertaSolaAt: NOW }, NOW, R, NINGUNO)).not.toThrow();
  });
});
