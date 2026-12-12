import { describe, expect, it } from 'vitest';
import type { ClaseEquipo, LugarEquipo, ReservaEquipo } from '@/lib/equipo/dia';
import { elegible, llegaron, lugaresDeClase, lugaresDeSemana, resumenLugares, sinLista } from '@/lib/panel/lugares';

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

  it('el resumen con la lista a medias dice cuántas faltan por marcar', () => {
    const marcada = (n: number, attendance: 'llego' | 'falta' | null) => lugar(n, reserva(`b${n}`, 'A', { attendance }));
    expect(resumenLugares(lugaresDeClase(clase([marcada(1, 'llego'), marcada(2, null), marcada(3, null), marcada(4, null), marcada(5, null)])))).toBe('1 llegó · 4 sin marcar');
    expect(resumenLugares(lugaresDeClase(clase([marcada(1, 'llego'), marcada(2, 'falta'), marcada(3, null), lugar(4)])))).toBe('1 llegó · 1 faltó · 1 sin marcar');
  });

  it('el lugar apartado para la lista de espera no cuenta como ocupado (como `ClaseEquipo.ocupados`): se dice aparte', () => {
    const c = clase([1, 2, 3, 4].map((n) => lugar(n, reserva(`b${n}`, 'A'))).concat(lugar(5, null, true)));
    expect(resumenLugares(lugaresDeClase(c))).toBe('4 de 5 lugares ocupados · 1 apartado');
    expect(resumenLugares(lugaresDeClase(clase([lugar(1), lugar(2, null, true), lugar(3, null, true)])))).toBe('0 de 3 lugares ocupados · 2 apartados');
  });
});

describe('los lugares de una clase en la semana', () => {
  it('una que viene: los ocupados primero y el resto libre', () => {
    expect(estados(lugaresDeSemana({ ocupados: 3, cupo: 5, faltaron: null, terminada: false }))).toEqual(['ocupado', 'ocupado', 'ocupado', 'libre', 'libre']);
  });
  it('una que ya pasó: los que llegaron, los que faltaron y los libres', () => {
    expect(estados(lugaresDeSemana({ ocupados: 4, cupo: 5, faltaron: 1, terminada: true }))).toEqual(['llego', 'llego', 'llego', 'falto', 'libre']);
  });
  it('una de hoy que ya terminó con dos sin marcar: no las da por llegadas', () => {
    const ls = lugaresDeSemana({ ocupados: 4, cupo: 5, faltaron: 1, terminada: true, sinMarcar: 2 });
    expect(estados(ls)).toEqual(['llego', 'ocupado', 'ocupado', 'falto', 'libre']);
    expect(resumenLugares(ls)).toBe('1 llegó · 1 faltó · 2 sin marcar');
  });
  it('le falta la lista: solo hoy, ya terminada y con alguna reserva sin marcar, aunque el reloj la haya cerrado', () => {
    const c = (terminada: boolean, ...rs: (Partial<ReservaEquipo> | null)[]) => ({ terminada, lugares: rs.map((r, i) => ({ reformer: { id: `${i}`, number: i + 1, label: '' }, apartado: false, reserva: r && reserva(`${i}`, 'Ana', r) })) });
    const aMedias = [{ status: 'tomada', attendance: 'llego' }, { status: 'tomada', attendance: null }] as const;
    expect(sinLista(c(true, ...aMedias), true)).toBe(true);
    expect(sinLista(c(true, ...aMedias), false)).toBe(false);
    expect(sinLista(c(false, ...aMedias), true)).toBe(false);
    expect(sinLista(c(true, { attendance: 'llego' }, { attendance: 'falta' }), true)).toBe(false);
    expect(sinLista(c(true, null), true)).toBe(false);
  });
  it('en una clase, hoy y sin su lista: solo las marcadas van como llegadas; de otro día, todas menos las faltas', () => {
    const marcas = ['llego', null, 'falta'] as const;
    const c = { terminada: true, lugares: marcas.map((attendance, i) => ({ reformer: { id: `${i}`, number: i + 1, label: '' }, apartado: false, reserva: reserva(`${i}`, 'Ana', { attendance }) })) };
    expect(estados(lugaresDeClase(c, null, true))).toEqual(['llego', 'ocupado', 'falto']);
    expect(estados(lugaresDeClase(c))).toEqual(['llego', 'llego', 'falto']);
  });
  it('más reservas que cupo (un reformer fuera de uso con alguien): no se pierde ninguna', () => {
    expect(lugaresDeSemana({ ocupados: 6, cupo: 5, faltaron: null, terminada: false })).toHaveLength(6);
  });
});
