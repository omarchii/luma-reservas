import { describe, expect, it } from 'vitest';
import { type Decidido, faltaDe, seEnsena } from '@/lib/nomina/comparar';

/* Lo que falta de una clase o de un bono de un periodo cerrado, y cuándo se enseña (spec 4c §8.1; §16, 22 y 36). */

const K = 'clase:1';
const d = (que: Decidido['que'], cents: number, clave = K): Decidido => ({ clave, que, cents });
const falta = (hoy: number, foto: number, decididos: Decidido[] = [], sinTarifa = false) => faltaDe(K, hoy, foto, sinTarifa, decididos)?.cents ?? null;

describe('lo que falta', () => {
  it('lo de hoy menos la foto, a favor y en contra; igual, nada', () => {
    expect([falta(30000, 25000), falta(0, 25000), falta(25000, 25000), falta(0, 0)]).toEqual([5000, -25000, null, null]);
    expect(faltaDe(K, 30000, 25000, false, [])).toEqual({ clave: K, cents: 5000, sinTarifa: false });
  });

  it('lo que ya se pasó cuenta: corregida de regreso sale al revés', () => {
    expect(falta(0, 25000, [d('paso', -25000)])).toBeNull();
    expect(falta(25000, 25000, [d('paso', -25000)])).toBe(25000);
    expect(falta(25000, 25000, [d('paso', -25000), d('paso', 25000)])).toBeNull();
    expect(falta(33000, 25000, [d('paso', 5000)])).toBe(3000);
  });

  it('lo dejado así tapa hasta su cantidad: si crece, sale lo que se pasa', () => {
    expect(falta(0, 25000, [d('asi', -25000)])).toBeNull();
    expect([falta(28000, 25000, [d('asi', 5000)]), falta(30000, 25000, [d('asi', 5000)]), falta(33000, 25000, [d('asi', 5000)])]).toEqual([null, null, 3000]);
    expect(falta(33000, 25000, [d('asi', 5000), d('asi', 3000)])).toBeNull();
    expect(falta(0, 25000, [d('asi', -20000)])).toBe(-5000);
  });

  it('lo dejado así no tapa el signo contrario: sale completa; de regreso a la foto, nada', () => {
    expect([falta(20000, 25000, [d('asi', 5000)]), falta(30000, 25000, [d('asi', -5000)]), falta(25000, 25000, [d('asi', -25000)])]).toEqual([-5000, 5000, null]);
  });

  it('se pasó y además se dejó así: primero cuenta lo pasado', () => {
    expect(falta(25000, 25000, [d('paso', -25000), d('asi', 25000)])).toBeNull();
    expect(falta(30000, 25000, [d('paso', -25000), d('asi', 25000)])).toBe(5000);
  });

  it('lo decidido de otra clase o de otro bono no cuenta, ni un «No pagarla»', () => {
    expect(falta(30000, 25000, [d('asi', 5000, 'clase:2'), d('paso', 5000, 'n_clases'), d('no_pagada', 0)])).toBe(5000);
  });

  it('sin tarifa sale aunque valga $0, hasta que se deja así; con su tarifa, vuelve a salir', () => {
    expect(faltaDe(K, 0, 0, true, [])).toEqual({ clave: K, cents: 0, sinTarifa: true });
    expect(falta(0, 0, [d('asi', 0)], true)).toBeNull();
    expect(falta(25000, 0, [d('asi', 0)])).toBe(25000);
    expect(faltaDe(K, 4000, 0, true, [d('asi', 0)])).toEqual({ clave: K, cents: 4000, sinTarifa: true });
  });
});

describe('si se enseña', () => {
  const f = (cents: number, x: { sinTarifa?: boolean; puedeNoPagarse?: boolean } = {}) => ({ clave: K, cents, sinTarifa: false, ...x });
  it('no, si se compensa y suma $0; sí, si falta una tarifa o una se puede no pagar', () => {
    expect([seEnsena([]), seEnsena([f(25000), f(-25000)]), seEnsena([f(25000), f(-20000)]), seEnsena([f(-5000)])]).toEqual([false, false, true, true]);
    expect([seEnsena([f(0, { sinTarifa: true })]), seEnsena([f(5000), f(-5000), f(0, { sinTarifa: true })])]).toEqual([true, true]);
    expect([seEnsena([f(25000, { puedeNoPagarse: true }), f(-25000)]), seEnsena([f(25000, { puedeNoPagarse: false }), f(-25000)])]).toEqual([true, false]);
  });
});
