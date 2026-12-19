import { describe, expect, it } from 'vitest';
import type { ClaseEquipo, LugarEquipo } from '@/lib/equipo/dia';
import {
  SIN_CLASES_HOY,
  SIN_CLASES_OTRO_DIA,
  bajoTituloQuien,
  clasesParaCancelar,
  sinClasesTitulo,
  tituloQuien,
  vozDeClase,
} from '@/lib/panel/inicio-cancelar';
import { at } from './helpers/booking';

const HOY = '2026-12-09';
const lugar = (n: number, con: boolean): LugarEquipo =>
  ({ reformer: n, apartado: null, reserva: con ? { id: `b${n}`, alumna: { id: `s${n}`, name: `Alumna ${n}`, lastName: 'Prueba' } } : null }) as unknown as LugarEquipo;
const clase = (id: string, time: string, conLugar: number, o: Partial<ClaseEquipo> = {}): ClaseEquipo =>
  ({
    id, localDate: HOY, time, startsAt: at(HOY, time), status: 'programada', ocupados: conLugar,
    coach: { id: 'c1', name: 'Andrea Prueba', short: 'Andrea', first: 'Andrea', photo: null },
    lugares: [1, 2, 3, 4, 5].map((n) => lugar(n, n <= conLugar)), ...o,
  }) as ClaseEquipo;

describe('«Cancelar» del Inicio: qué clases salen (crítica 1, F9)', () => {
  const ahora = at(HOY, '08:52');
  const dia = [clase('a', '08:00', 3), clase('b', '09:00', 5), clase('c', '10:00', 0), clase('d', '18:00', 2, { status: 'cancelada' })];
  it('con `clases.cancelar`: las que no han empezado, también sin alumnas', () => {
    expect(clasesParaCancelar(dia, { todaLaClase: true }, ahora).map((c) => c.id)).toEqual(['b', 'c']);
  });
  it('sin él (Recepción): solo las que tienen alumnas', () => {
    expect(clasesParaCancelar(dia, { todaLaClase: false }, ahora).map((c) => c.id)).toEqual(['b']);
  });
  it('la que empieza justo ahora ya no sale', () => {
    expect(clasesParaCancelar(dia, { todaLaClase: true }, at(HOY, '09:00')).map((c) => c.id)).toEqual(['c']);
  });
  it('la hora llega como texto desde la acción: también cuenta', () => {
    const texto = dia.map((c) => ({ ...c, startsAt: c.startsAt.toISOString() as unknown as Date }));
    expect(clasesParaCancelar(texto, { todaLaClase: true }, ahora).map((c) => c.id)).toEqual(['b', 'c']);
  });
});

describe('«Cancelar» del Inicio: cómo se dice', () => {
  it('el renglón para el lector, el título y su renglón', () => {
    const c = clase('b', '09:00', 4);
    expect(vozDeClase(c, HOY)).toBe('Hoy, miércoles 9, 9:00 AM, con Andrea, 4 de 5');
    expect(bajoTituloQuien(c, HOY)).toBe('Hoy, 9:00 AM · con Andrea');
    expect(bajoTituloQuien({ ...c, localDate: '2026-12-10' }, HOY)).toBe('Jueves 10, 9:00 AM · con Andrea');
    expect(tituloQuien(4)).toBe('¿A quién le cancelas?');
    expect(tituloQuien(0)).toBe('Nadie ha reservado');
  });
  it('sin clases: hoy, «Hoy ya no quedan clases»; otro día, «Ese día no hay clases»', () => {
    expect(sinClasesTitulo(HOY, HOY)).toBe(SIN_CLASES_HOY);
    expect(sinClasesTitulo('2026-12-13', HOY)).toBe(SIN_CLASES_OTRO_DIA);
    expect(SIN_CLASES_HOY).toBe('Hoy ya no quedan clases');
    expect(SIN_CLASES_OTRO_DIA).toBe('Ese día no hay clases');
  });
});
