import { describe, expect, it } from 'vitest';
import { CambioMientrasError, MIENTRAS_LO_VEIAS, marcaDe } from '@/lib/ajustes/marca';
import { ConflictError, UserFacingError } from '@/lib/errors';

describe('la marca de lo que se leyó', () => {
  it('no depende del orden de las llaves, sí de los valores y del orden de las listas', () => {
    expect(marcaDe({ a: 1, b: { c: 'x', d: [1, 2] } })).toBe(marcaDe({ b: { d: [1, 2], c: 'x' }, a: 1 }));
    expect(marcaDe({ a: 1 })).not.toBe(marcaDe({ a: 2 }));
    expect(marcaDe([1, 2])).not.toBe(marcaDe([2, 1]));
    expect(marcaDe(7)).not.toBe(marcaDe('7'));
    expect(marcaDe(7)).toMatch(/^[0-9a-f]{64}$/);
  });

  it('una fecha vale lo mismo que su texto ISO, y lo que no está es igual a lo indefinido', () => {
    const d = new Date('2026-12-07T16:00:00.000Z');
    expect(marcaDe({ cuando: d })).toBe(marcaDe({ cuando: '2026-12-07T16:00:00.000Z' }));
    expect(marcaDe({ a: 1, b: undefined })).toBe(marcaDe({ a: 1 }));
    expect(marcaDe(undefined)).toBe(marcaDe(null));
  });

  it('un Map o un Set no tiene marca (en JSON serían `{}`): se manda como arreglo', () => {
    expect(() => marcaDe(new Map([['a', 1]]))).toThrow(TypeError);
    expect(() => marcaDe({ dias: new Set([1, 2]) })).toThrow(TypeError);
  });

  it('el error del cambio mientras lo veía es un conflicto, con lo de ahora', () => {
    const err = new CambioMientrasError({ valor: 3 });
    expect(err).toBeInstanceOf(ConflictError);
    expect(err).toBeInstanceOf(UserFacingError);
    expect(err.code).toBe('conflict');
    expect(err.message).toBe(MIENTRAS_LO_VEIAS);
    expect(MIENTRAS_LO_VEIAS).toBe('Alguien cambió esto mientras lo veías.');
    expect(err.actual).toEqual({ valor: 3 });
  });

  it('el choque puede traer su propio mensaje; sin él, «Alguien cambió esto mientras lo veías.»', () => {
    const err = new CambioMientrasError({ valor: 4 }, 'Alguien más ya lo sacó de uso.');
    expect(err).toBeInstanceOf(ConflictError);
    expect(err.code).toBe('conflict');
    expect(err.message).toBe('Alguien más ya lo sacó de uso.');
    expect(err.actual).toEqual({ valor: 4 });
  });
});
