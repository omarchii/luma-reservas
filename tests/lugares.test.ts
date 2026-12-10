import { describe, expect, it } from 'vitest';
import type { ClaseEquipo, LugarEquipo, ReservaEquipo } from '@/lib/equipo/dia';
import { elegible, llegaron, lugaresDeClase, lugaresDeSemana, resumenLugares } from '@/lib/panel/lugares';

const reserva = (id: string, name: string, r: Partial<ReservaEquipo> = {}): ReservaEquipo => ({
  id,
  alumna: { id: `s-${id}`, name, lastName: 'Prueba' },
  status: 'reservada',
  attendance: null,
  marcas: { sinClases: false, venceEseDia: false },
  salud: null,
  notaAlumna: null,
  ...r,
});
const lugar = (n: number, r: ReservaEquipo | null = null, apartado = false): LugarEquipo => ({ reformer: { id: `rf${n}`, number: n, label: '' }, reserva: r, apartado });
const clase = (lugares: LugarEquipo[], terminada = false): Pick<ClaseEquipo, 'lugares' | 'terminada'> => ({ lugares, terminada });
const estados = (ls: { estado: string }[]) => ls.map((l) => l.estado);

describe('los lugares de una clase', () => {
  it('una clase que viene: ocupado, apartado para la espera, elegido y libre; en orden por número', () => {
    const c = clase([lugar(3), lugar(1, reserva('b1', 'Camila')), lugar(4), lugar(2, null, true)]);
    const ls = lugaresDeClase(c, 'rf4');
    expect(ls.map((l) => l.numero)).toEqual([1, 2, 3, 4]);
    expect(estados(ls)).toEqual(['ocupado', 'apartado', 'libre', 'elegido']);
    expect(ls[0]).toMatchObject({ etiqueta: 'Lugar 1', reformerId: 'rf1', reservaId: 'b1', alumna: 'Camila' });
    expect(ls.map(elegible)).toEqual([false, false, true, true]);
  });

  it('pasando lista: llegó, faltó y sin marcar', () => {
    const c = clase([lugar(1, reserva('b1', 'A', { attendance: 'llego' })), lugar(2, reserva('b2', 'B', { attendance: 'falta' })), lugar(3, reserva('b3', 'C'))]);
    expect(estados(lugaresDeClase(c))).toEqual(['llego', 'falto', 'ocupado']);
  });

  it('una clase que ya terminó: sin marcar cuenta como que llegó; la falta del reloj cuenta como falta (decisión 10)', () => {
    const c = clase([lugar(1, reserva('b1', 'A')), lugar(2, reserva('b2', 'B', { status: 'falta' })), lugar(3, reserva('b3', 'C', { status: 'tomada', attendance: 'llego' })), lugar(4)], true);
    expect(estados(lugaresDeClase(c))).toEqual(['llego', 'falto', 'llego', 'libre']);
    expect(llegaron(c)).toBe(2);
  });

  it('«Llegaron N»: las reservas menos las faltas; los libres y los apartados no cuentan', () => {
    const c = clase([lugar(1, reserva('b1', 'A', { attendance: 'llego' })), lugar(2, reserva('b2', 'B', { attendance: 'falta' })), lugar(3, null, true), lugar(4)]);
    expect(llegaron(c)).toBe(1);
  });

  it('el resumen para el lector', () => {
    expect(resumenLugares(lugaresDeClase(clase([lugar(1, reserva('b1', 'A')), lugar(2), lugar(3)])))).toBe('1 de 3 lugares ocupados');
    const pasada = clase([lugar(1, reserva('b1', 'A')), lugar(2, reserva('b2', 'B', { attendance: 'falta' })), lugar(3)], true);
    expect(resumenLugares(lugaresDeClase(pasada))).toBe('1 llegó · 1 faltó');
    const sinFaltas = clase([lugar(1, reserva('b1', 'A')), lugar(2, reserva('b2', 'B'))], true);
    expect(resumenLugares(lugaresDeClase(sinFaltas))).toBe('2 llegaron');
  });
});

describe('los lugares de una clase en la semana', () => {
  it('una que viene: los ocupados primero y el resto libre', () => {
    expect(estados(lugaresDeSemana({ ocupados: 3, cupo: 5, faltaron: null, terminada: false }))).toEqual(['ocupado', 'ocupado', 'ocupado', 'libre', 'libre']);
  });
  it('una que ya pasó: los que llegaron, los que faltaron y los libres', () => {
    expect(estados(lugaresDeSemana({ ocupados: 4, cupo: 5, faltaron: 1, terminada: true }))).toEqual(['llego', 'llego', 'llego', 'falto', 'libre']);
  });
  it('más reservas que cupo (un reformer fuera de uso con alguien): no se pierde ninguna', () => {
    expect(lugaresDeSemana({ ocupados: 6, cupo: 5, faltaron: null, terminada: false })).toHaveLength(6);
  });
});
