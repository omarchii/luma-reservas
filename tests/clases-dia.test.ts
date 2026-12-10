import { describe, expect, it } from 'vitest';
import {
  cierreDelDia, clasesALaVista, elDia, estadoDelDia, fraseVacio, juntar, mesDe, nombreDeClase, puedeVerClases,
  quienCerro, rangoDeSemana, sePuedeAbrir, tituloDeClases, turnosDe,
} from '@/lib/panel/clases/dia';
import type { PermissionKey } from '@/lib/permissions/catalog';

const can = (origen: 'clase' | 'dia' | 'manana' | 'tarde' | 'horario', por: string | null = 'Ximena') => ({ cancelada: { origen, por } });
const vive = { cancelada: null };

describe('lo puro del día de Clases', () => {
  it('turnos: la mañana antes de las 14:00, sin turnos vacíos', () => {
    expect(turnosDe([{ time: '08:00' }, { time: '09:00' }, { time: '18:00' }])).toEqual([
      { turno: 'manana', clases: [{ time: '08:00' }, { time: '09:00' }] },
      { turno: 'tarde', clases: [{ time: '18:00' }] },
    ]);
    expect(turnosDe([{ time: '13:59' }]).map((t) => t.turno)).toEqual(['manana']);
    expect(turnosDe([{ time: '14:00' }]).map((t) => t.turno)).toEqual(['tarde']);
  });
  it('cómo se cerró el día', () => {
    expect(cierreDelDia([vive, can('clase')])).toBeNull();
    expect(cierreDelDia([vive, can('tarde')])).toBe('tarde');
    expect(cierreDelDia([can('manana'), vive])).toBe('manana');
    expect(cierreDelDia([can('dia')])).toBe('dia');
    expect(cierreDelDia([can('manana'), can('tarde')])).toBe('dia');
  });
  it('lo cerrado no se pinta como clase; la cancelada sola sí, tachada', () => {
    expect(clasesALaVista([vive, can('clase'), can('tarde'), can('horario')])).toEqual([vive, can('clase'), can('horario')]);
  });
  it('quién cerró esa parte', () => {
    expect(quienCerro([vive, can('tarde', 'Ximena')], 'tarde')).toBe('Ximena');
    expect(quienCerro([can('dia', null)], 'dia')).toBeNull();
  });
  it('el vacío, con sus textos exactos (abrir6)', () => {
    expect(fraseVacio({ pasado: false, esCoach: false, descansa: false, nombreDia: 'martes' })).toEqual({ titulo: 'No hay clases este día', texto: 'Elige otro día arriba.' });
    expect(fraseVacio({ pasado: true, esCoach: false, descansa: false, nombreDia: 'martes' }).titulo).toBe('No hubo clases este día');
    expect(fraseVacio({ pasado: false, esCoach: true, descansa: false, nombreDia: 'martes' }).titulo).toBe('No das clases este día');
    expect(fraseVacio({ pasado: true, esCoach: true, descansa: false, nombreDia: 'martes' }).titulo).toBe('No diste clases este día');
    expect(fraseVacio({ pasado: false, esCoach: false, descansa: true, nombreDia: 'domingo' }).texto).toBe('El domingo el estudio descansa.');
  });
  it('nombres y fechas en palabras', () => {
    expect(nombreDeClase({ localDate: '2026-12-08', time: '08:00' })).toBe('Martes 8 AM');
    expect(nombreDeClase({ localDate: '2026-12-08', time: '18:30' })).toBe('Martes 6:30 PM');
    expect(elDia('2026-12-17')).toBe('jueves 17');
    expect(mesDe('2026-11-30')).toBe('Noviembre 2026');
    expect(rangoDeSemana('2026-12-07')).toBe('7 – 13 de diciembre');
    expect(rangoDeSemana('2026-11-30')).toBe('30 de noviembre – 6 de diciembre');
    expect(juntar(['a'])).toBe('a');
    expect(juntar(['a', 'b'])).toBe('a y b');
    expect(juntar(['a', 'b', 'c'])).toBe('a, b y c');
  });
  it('cómo está un día', () => {
    const v = { hoy: '2026-12-09', vistaHasta: '2026-12-16', abiertosAntes: ['2026-12-19'] };
    expect(['2026-12-08', '2026-12-09', '2026-12-16', '2026-12-17', '2026-12-19'].map((f) => estadoDelDia(f, v))).toEqual(['pasado', 'hoy', 'abierto', 'sinAbrir', 'abierto']);
  });
  it('quién ve Clases', () => {
    expect(puedeVerClases(new Set<PermissionKey>(['clases.ver_propias']))).toBe(true);
    expect(puedeVerClases(new Set<PermissionKey>(['alumnas.ver']))).toBe(false);
    expect(tituloDeClases(new Set<PermissionKey>(['clases.ver_todas', 'clases.ver_propias']))).toBe('Clases');
    expect(tituloDeClases(new Set<PermissionKey>(['clases.ver_propias']))).toBe('Mis clases');
  });
  it('se puede abrir hasta lo armado, y no después (el servidor rechaza o salta esos días)', () => {
    const v = { armadoHasta: '2026-12-23' };
    expect(['2026-12-17', '2026-12-23', '2026-12-24'].map((f) => sePuedeAbrir(f, v))).toEqual([true, true, false]);
  });
});
