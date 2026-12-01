import { describe, expect, it } from 'vitest';
import { FIRST_TIME, firstTimeStep, type FirstTimeStepDef } from '@/lib/alumna/first-time';

const nueva = { profileComplete: false, healthAskedAt: null };
const conDatos = { profileComplete: true, healthAskedAt: null };
const termino = { profileComplete: true, healthAskedAt: new Date('2026-12-01T15:00:00Z') };

describe('el paso a paso de la primera vez', () => {
  it('trae Tus datos y Conócete, en ese orden', () => {
    expect(FIRST_TIME.map((s) => [s.key, s.name])).toEqual([
      ['datos', 'Tus datos'],
      ['conocete', 'Conócete'],
    ]);
  });

  it('una alumna nueva empieza en Tus datos: paso 1 de 2', () => {
    expect(firstTimeStep(nueva)).toEqual({ key: 'datos', name: 'Tus datos', n: 1, of: 2 });
  });

  it('con sus datos sigue Conócete: paso 2 de 2', () => {
    expect(firstTimeStep(conDatos)).toEqual({ key: 'conocete', name: 'Conócete', n: 2, of: 2 });
  });

  it('si ya guardó o saltó Conócete, terminó', () => {
    expect(firstTimeStep(termino)).toBeNull();
  });

  it('un paso que se agrega en medio (como «Tu plan» del 3) entra en la cuenta', () => {
    const plan: FirstTimeStepDef = { key: 'plan', name: 'Tu plan', order: 50, applies: () => true, done: () => false };
    expect(firstTimeStep(conDatos, [...FIRST_TIME, plan])).toEqual({ key: 'plan', name: 'Tu plan', n: 2, of: 3 });
    expect(firstTimeStep(nueva, [...FIRST_TIME, plan])).toEqual({ key: 'datos', name: 'Tus datos', n: 1, of: 3 });
  });

  it('un paso que no le toca no cuenta (quien ya trae clases no ve «Tu plan»)', () => {
    const plan: FirstTimeStepDef = { key: 'plan', name: 'Tu plan', order: 50, applies: () => false, done: () => false };
    expect(firstTimeStep(conDatos, [...FIRST_TIME, plan])).toEqual({ key: 'conocete', name: 'Conócete', n: 2, of: 2 });
  });
});
