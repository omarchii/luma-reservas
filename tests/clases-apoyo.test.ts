import { describe, expect, it } from 'vitest';
import { APOYO_AGREGAR, APOYO_MOVER, APOYO_REABRIR, apoyoCoach, noTieneCuenta, renglonDeApoyo, sinCuentaDe } from '@/lib/panel/clases/apoyo';

describe('el renglón de apoyo: uno solo por hoja (bloque 8, punto 13)', () => {
  it('los de siempre, como los aprobó el usuario', () => {
    expect(APOYO_REABRIR).toBe('Vuelven vacías: las reservas no regresan.');
    expect(APOYO_AGREGAR).toBe('Es solo esta vez; el horario fijo va en Ajustes.');
    expect(APOYO_MOVER).toBe('Conservan su lugar o cancelan sin costo.');
    expect(apoyoCoach('Mary Tere')).toBe('Solo esta clase; después sigue Mary Tere.');
  });

  it('una clase extra no tiene coach de siempre: dice que es solo esta vez', () => {
    expect(apoyoCoach(null)).toBe(APOYO_AGREGAR);
  });

  it('la coach sin cuenta (no le llega aviso)', () => {
    expect(noTieneCuenta('Ross')).toBe('Ross no tiene cuenta: avísale tú.');
    expect(sinCuentaDe({ short: 'Ross', sinCuenta: true })).toBe('Ross');
    expect(sinCuentaDe({ short: 'Ross', sinCuenta: false })).toBeNull();
    expect(sinCuentaDe(undefined)).toBeNull();
  });

  it('manda el error; si no hay, el de la cuenta; si no, el de siempre', () => {
    const deSiempre = APOYO_MOVER;
    expect(renglonDeApoyo({ error: 'A esa hora ya hay otra clase.', sinCuenta: 'Ross', deSiempre })).toBe('A esa hora ya hay otra clase.');
    expect(renglonDeApoyo({ error: null, sinCuenta: 'Ross', deSiempre })).toBe('Ross no tiene cuenta: avísale tú.');
    expect(renglonDeApoyo({ error: null, sinCuenta: null, deSiempre })).toBe(deSiempre);
    // Un error vacío no es error.
    expect(renglonDeApoyo({ error: '', sinCuenta: null, deSiempre })).toBe(deSiempre);
  });
});
