import { describe, expect, it } from 'vitest';
import { hrefDeClase, hrefDelDia } from '@/lib/equipo/inicio/enlaces';
import { hrefClases, leerDireccion, lunesDe } from '@/lib/panel/clases/direccion';

const HOY = '2026-12-09';
const ID = '3f2c1a4e-5b6d-4e7f-8a9b-0c1d2e3f4a5b';

describe('la dirección de Clases (spec 6.2; contrato con el Inicio)', () => {
  it('sin nada: hoy, el día y ninguna clase', () => {
    expect(leerDireccion({}, HOY)).toEqual({ dia: HOY, clase: null, vista: 'dia', semana: null });
  });
  it('una fecha inválida abre hoy', () => {
    for (const d of ['2026-02-31', 'mañana', '2026-1-5', '', '2026-12-09T00:00']) expect(leerDireccion({ dia: d }, HOY).dia).toBe(HOY);
  });
  it('la clase solo si parece un id', () => {
    expect(leerDireccion({ clase: ID }, HOY).clase).toBe(ID);
    expect(leerDireccion({ clase: '1 or 1=1' }, HOY).clase).toBeNull();
  });
  it('la vista es «semana» o «dia»; la semana, solo un lunes', () => {
    expect(leerDireccion({ vista: 'semana', semana: '2026-12-07' }, HOY)).toMatchObject({ vista: 'semana', semana: '2026-12-07' });
    expect(leerDireccion({ vista: 'semana', semana: '2026-12-08' }, HOY).semana).toBeNull();
    expect(leerDireccion({ vista: 'mes' }, HOY).vista).toBe('dia');
  });
  it('un parámetro repetido toma el primero', () => {
    expect(leerDireccion({ dia: ['2026-12-10', '2026-12-11'] }, HOY).dia).toBe('2026-12-10');
  });
  it('contrato: el día y la clase dan la misma dirección que el Inicio, y se leen igual', () => {
    expect(hrefClases({ dia: '2026-12-10' })).toBe(hrefDelDia('2026-12-10'));
    expect(hrefClases({ dia: '2026-12-10', clase: ID })).toBe(hrefDeClase({ id: ID, localDate: '2026-12-10' }));
    const sp = Object.fromEntries(new URL(hrefDeClase({ id: ID, localDate: '2026-12-10' }), 'http://x').searchParams);
    expect(leerDireccion(sp, HOY)).toEqual({ dia: '2026-12-10', clase: ID, vista: 'dia', semana: null });
  });
  it('la semana solo suma (duda 10)', () => {
    expect(hrefClases({ vista: 'semana', semana: '2026-12-07' })).toBe('/panel/clases?vista=semana&semana=2026-12-07');
    expect(hrefClases({ vista: 'semana' })).toBe('/panel/clases?vista=semana');
    expect(hrefClases({})).toBe('/panel/clases');
  });
  it('el lunes de una fecha', () => {
    expect(lunesDe('2026-12-09')).toBe('2026-12-07');
    expect(lunesDe('2026-12-13')).toBe('2026-12-07');
    expect(lunesDe('2026-12-07')).toBe('2026-12-07');
  });
});
