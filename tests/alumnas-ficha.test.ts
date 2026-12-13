import { describe, expect, it } from 'vitest';
import type { ClaseFicha, Ficha } from '@/lib/equipo/ficha';
import { PASADAS_MAX } from '@/lib/equipo/ficha';
import {
  CIRCULOS_MAX,
  CLASES_A_LA_VISTA,
  PASADAS_A_LA_VISTA,
  accionesDeFicha,
  alumnaDesde,
  clasesDeLaFicha,
  columnasDeCirculos,
  cuandoEs,
  diasParaReservar,
  horaCorta,
  lineasDeFila,
  ofreceDevolver,
  paqueteDeLaFicha,
  renglonDeClase,
  renglonesDeSalud,
  resumenDeClases,
} from '@/lib/panel/alumnas/ficha';

const HOY = '2026-12-09';
/** Las reglas de arranque (`src/lib/booking/rules.ts`): se abre 7 días antes; el Ilimitado, una clase por día. */
const REGLAS: Ficha['reglas'] = { abreDias: 7, ilimitadoPorDia: 1 };

const clase = (o: Partial<ClaseFicha> = {}): ClaseFicha => ({
  bookingId: 'b1',
  classId: 'c1',
  localDate: '2026-12-10',
  time: '08:00',
  coach: 'Camila Ruiz', // el nombre completo (`teamMember.name`): la ficha dice el corto, `coachVista.short`
  status: 'reservada',
  devuelta: false,
  paqueteVencido: false,
  paqueteVenceHoy: false,
  delIlimitado: false,
  puedeDevolver: false,
  puedeCambiar: true,
  reformerId: 'r2',
  reformerNumber: 2,
  coachVista: { id: 'co1', name: 'Camila Ruiz', short: 'Cami', first: 'Camila', photo: null },
  ...o,
});

const PUEDE_NADA: Ficha['puede'] = { reservar: false, vender: false, cortesia: false, ajustar: false, devolver: false, devolverVencido: false, nota: false, datos: false };

const paquete = (o: Partial<NonNullable<Ficha['paquete']>> = {}): NonNullable<Ficha['paquete']> => ({
  id: 'p1',
  name: 'Paquete 8',
  classes: 8,
  startsOn: '2026-12-01',
  expiresOn: '2026-12-31',
  vencido: false,
  quedan: 3,
  circulos: [],
  ...o,
});

type DeLaTarjeta = Parameters<typeof paqueteDeLaFicha>[0];
/** La tarjeta del paquete con lo de siempre: sin seña, el «Paquete 8» de arriba y las reglas de arranque. */
const tarjeta = (o: Partial<DeLaTarjeta> = {}) => paqueteDeLaFicha({ sena: null, paquete: paquete(), reglas: REGLAS, ...o }, HOY)!;

describe('las acciones de la ficha', () => {
  it('sin permisos no sale ninguna', () => {
    expect(accionesDeFicha({ puede: PUEDE_NADA, paquete: paquete(), porEmpezar: [] })).toEqual([]);
  });
  it('Reservarle con reservar, Vender paquete con vender o con cortesía, Ajustar con ajustar y algo que ajustar', () => {
    const todo = { ...PUEDE_NADA, reservar: true, vender: true, ajustar: true };
    expect(accionesDeFicha({ puede: todo, paquete: paquete(), porEmpezar: [] }).map((a) => a.texto)).toEqual(['Reservarle', 'Vender paquete', 'Ajustar']);
    expect(accionesDeFicha({ puede: { ...PUEDE_NADA, cortesia: true }, paquete: null, porEmpezar: [] }).map((a) => a.clave)).toEqual(['vender']);
  });
  it('Ajustar lleva el paquete que usa; sin él, el primero por empezar; sin ninguno, no sale', () => {
    const p = { ...PUEDE_NADA, ajustar: true };
    expect(accionesDeFicha({ puede: p, paquete: paquete({ id: 'usa' }), porEmpezar: [] })[0]).toEqual({ clave: 'ajustar', texto: 'Ajustar', packageId: 'usa' });
    const empieza = { id: 'luego', name: 'Paquete 4', classes: 4, startsOn: '2026-12-20', expiresOn: '2027-01-20', quedan: 4, circulos: [] };
    expect(accionesDeFicha({ puede: p, paquete: null, porEmpezar: [empieza] })[0]?.packageId).toBe('luego');
    expect(accionesDeFicha({ puede: p, paquete: null, porEmpezar: [] })).toEqual([]);
  });
  it('con un Ilimitado también sale Ajustar (solo su fecha: dibujo de lo apartado, grupo F, aprobado el 2026-12-12)', () => {
    const p = { ...PUEDE_NADA, ajustar: true };
    expect(accionesDeFicha({ puede: p, paquete: paquete({ id: 'ili', classes: null, quedan: null }), porEmpezar: [] })).toEqual([{ clave: 'ajustar', texto: 'Ajustar', packageId: 'ili' }]);
    const ilimitado = { id: 'luego', name: 'Ilimitado', classes: null, startsOn: '2026-12-20', expiresOn: '2027-01-20', quedan: null, circulos: [] };
    expect(accionesDeFicha({ puede: p, paquete: null, porEmpezar: [ilimitado] })).toEqual([{ clave: 'ajustar', texto: 'Ajustar', packageId: 'luego' }]);
  });
});

describe('cada clase de «Sus clases»', () => {
  it('la hora corta y el día', () => {
    expect(horaCorta('08:00')).toBe('8:00 AM');
    expect(horaCorta('18:30')).toBe('6:30 PM');
    expect(horaCorta('12:00')).toBe('12:00 PM');
    expect(cuandoEs(HOY, '08:00', HOY)).toBe('Hoy, 8:00 AM');
    expect(cuandoEs('2026-12-10', '18:00', HOY)).toBe('Mañana, 6:00 PM');
    expect(cuandoEs('2026-12-04', '08:00', HOY)).toBe('Vie 4 dic, 8:00 AM');
  });
  it('la reservada: con quién (su nombre corto) y «Cambiarla» solo si se puede', () => {
    // `coach` es «Camila Ruiz»: «Cami» sale de `coachVista.short`.
    expect(renglonDeClase(clase(), HOY)).toEqual({ bookingId: 'b1', estado: 'reservada', titulo: 'Mañana, 8:00 AM', detalle: 'Con Cami · lugar 2', boton: 'cambiar' });
    expect(renglonDeClase(clase({ puedeCambiar: false }), HOY).boton).toBeNull();
  });
  it('la tomada, la falta, la cancelada tarde y la devuelta', () => {
    expect(renglonDeClase(clase({ status: 'tomada', localDate: '2026-12-04', puedeCambiar: false }), HOY)).toMatchObject({ estado: 'llego', detalle: 'Llegó · con Cami', boton: null });
    expect(renglonDeClase(clase({ status: 'falta', puedeDevolver: true, puedeCambiar: false }), HOY)).toMatchObject({ estado: 'falto', detalle: 'Faltó · con Cami', boton: 'devolver' });
    expect(renglonDeClase(clase({ status: 'cancelada_tarde', puedeDevolver: false, puedeCambiar: false }), HOY)).toMatchObject({ estado: 'tarde', detalle: 'Canceló tarde · con Cami', boton: null });
    expect(renglonDeClase(clase({ status: 'falta', devuelta: true, puedeCambiar: false }), HOY)).toMatchObject({ estado: 'regresada', detalle: 'Se la regresaron · con Cami', boton: null });
  });
  it('«Devolver» con el paquete vencido: sin el permiso de vencidos también sale (Recepción ve el aviso de la 10)', () => {
    const recepcion = { devolver: true, devolverVencido: false };
    const gerencia = { devolver: true, devolverVencido: true };
    const vencida = clase({ status: 'falta', paqueteVencido: true, puedeDevolver: false, puedeCambiar: false });
    expect(renglonDeClase(vencida, HOY, recepcion).boton).toBe('devolver');
    expect(renglonDeClase({ ...vencida, status: 'cancelada_tarde' }, HOY, recepcion).boton).toBe('devolver');
    expect(renglonDeClase(vencida, HOY).boton).toBeNull(); // sin `puede`, nadie
    expect(renglonDeClase(vencida, HOY, { devolver: false, devolverVencido: false }).boton).toBeNull();
    expect(renglonDeClase({ ...vencida, devuelta: true }, HOY, recepcion).boton).toBeNull();
    // Con el de vencidos, manda el servidor (`puedeDevolver` falso: el Ilimitado); vigente, también.
    expect(renglonDeClase(vencida, HOY, gerencia).boton).toBeNull();
    expect(renglonDeClase({ ...vencida, paqueteVencido: false }, HOY, recepcion).boton).toBeNull();
    expect(ofreceDevolver({ perdida: false, devuelta: false, vencido: true, puedeDevolver: false, delIlimitado: false }, recepcion)).toBe(false);
    // Del Ilimitado vencido ni Gerencia la devuelve: no se le ofrece a Recepción, sea de la fecha que sea (`delIlimitado`
    // viene de la reserva, tarea 1). De un paquete con clases vencido, sí.
    expect(renglonDeClase({ ...vencida, delIlimitado: true }, HOY, recepcion).boton).toBeNull();
    expect(renglonDeClase({ ...vencida, delIlimitado: true, localDate: '2026-10-20' }, HOY, recepcion).boton).toBeNull();
    expect(renglonDeClase({ ...vencida, delIlimitado: false, localDate: '2026-10-20' }, HOY, recepcion).boton).toBe('devolver');
  });
  it('las que vienen primero, luego las pasadas; el resumen', () => {
    const proximas = [clase({ bookingId: 'a' })];
    const pasadas = [clase({ bookingId: 'b', status: 'tomada' }), clase({ bookingId: 'c', status: 'tomada' })];
    expect(clasesDeLaFicha({ proximas, pasadas }).map((c) => c.bookingId)).toEqual(['a', 'b', 'c']);
    expect(resumenDeClases({ proximas, pasadas })).toBe('1 por venir · 2 pasadas');
    expect(resumenDeClases({ proximas: [], pasadas: [pasadas[0]] })).toBe('Ninguna por venir · 1 pasada');
    expect(resumenDeClases({ proximas: [], pasadas: [] })).toBe('Todavía no reserva');
    const muchas = Array.from({ length: PASADAS_A_LA_VISTA }, (_, i) => clase({ bookingId: `p${i}`, status: 'tomada' }));
    expect(resumenDeClases({ proximas: [], pasadas: muchas })).toBe('Ninguna por venir · 20 o más pasadas');
  });
  it('enseña cuatro antes de «Ver las N» y la copia del tope es la del servidor', () => {
    expect(CLASES_A_LA_VISTA).toBe(4);
    expect(PASADAS_A_LA_VISTA).toBe(PASADAS_MAX);
  });
});

describe('el paquete en círculos', () => {
  it('cada círculo: tomada, reservada, perdida (tocable solo si se puede devolver) y la que queda', () => {
    const pq = tarjeta({
      paquete: paquete({
        classes: 5, // los círculos son las usadas más las que quedan: con otro número, la etiqueta diría el ajuste
        circulos: [
          { estado: 'tomada', bookingId: 't' },
          { estado: 'reservada', bookingId: 'r' },
          { estado: 'perdida', bookingId: 'f', puedeDevolver: true },
          { estado: 'perdida', bookingId: 'g', puedeDevolver: false },
          { estado: 'queda' },
        ],
      }),
    });
    expect(pq.circulos.map((c) => [c.estado, c.tocable, c.etiqueta])).toEqual([
      ['tomada', false, 'Tomada'],
      ['reservada', false, 'Reservada'],
      ['perdida', true, 'Clase perdida. Devolvérsela'],
      ['perdida', false, 'Clase perdida'],
      ['queda', false, 'Le queda'],
    ]);
    expect(pq.leyenda).toBe('tocar');
    expect(pq).toMatchObject({ etiqueta: 'Su paquete · Paquete 8', titulo: 'Le quedan 3', sub: 'Vence el jueves 31 de diciembre', columnas: 5, barra: null });
  });
  it('cada perdida dice cuándo fue (de «Sus clases»), y su nombre empieza como antes', () => {
    const clases = {
      proximas: [],
      pasadas: [
        clase({ bookingId: 'f', status: 'falta', localDate: '2026-12-04', time: '08:00', puedeCambiar: false }),
        clase({ bookingId: 'g', status: 'cancelada_tarde', localDate: '2026-12-07', time: '18:00', puedeCambiar: false }),
      ],
    };
    const pq = tarjeta({
      clases,
      paquete: paquete({
        circulos: [
          { estado: 'perdida', bookingId: 'f', puedeDevolver: true },
          { estado: 'perdida', bookingId: 'g', puedeDevolver: false },
          { estado: 'perdida', bookingId: 'vieja', puedeDevolver: true }, // más vieja que las 20 pasadas: sin fecha
        ],
      }),
    });
    expect(pq.circulos.map((c) => c.etiqueta)).toEqual([
      'Clase perdida. Devolvérsela (Faltó: Vie 4 dic, 8:00 AM)',
      'Clase perdida (Canceló tarde: Lun 7 dic, 6:00 PM)',
      'Clase perdida. Devolvérsela',
    ]);
  });
  it('vencido, el perdido se toca también sin el permiso de vencidos (Recepción); sin `devolver`, no', () => {
    const vencido = paquete({ vencido: true, quedan: 0, circulos: [{ estado: 'perdida', bookingId: 'f', puedeDevolver: false }] });
    const toca = (puede?: { devolver: boolean; devolverVencido: boolean }) => tarjeta({ paquete: vencido, puede }).circulos[0].tocable;
    expect(toca({ devolver: true, devolverVencido: false })).toBe(true);
    expect(toca({ devolver: false, devolverVencido: false })).toBe(false);
    expect(toca()).toBe(false);
    expect(tarjeta({ paquete: vencido, puede: { devolver: true, devolverVencido: false } }).leyenda).toBe('tocar');
    // Sin `devolver`: el círculo no se toca y la leyenda dice solo «Clase perdida», apagada (apartados A, punto 1).
    expect(tarjeta({ paquete: vencido }).leyenda).toBe('quieta');
  });
  it('sin perdidas que tocar no hay leyenda; con 16, dos renglones de 8; nunca más de 8 por renglón', () => {
    const dieciseis = Array.from({ length: 16 }, () => ({ estado: 'queda' as const }));
    const pq = tarjeta({ paquete: paquete({ classes: 16, quedan: 16, circulos: dieciseis }) });
    expect(pq.leyenda).toBeNull();
    expect(pq.columnas).toBe(8);
    // Hasta 8, un renglón; luego los renglones justos de hasta 8, parejos (16: dos de 8, como el dibujo; 20: tres de 7).
    expect([0, 1, 8, 9, 10, 16, 17, 20, 24].map(columnasDeCirculos)).toEqual([0, 1, 8, 5, 5, 8, 6, 7, 8]);
  });
  it('con más de 24 clases, la barra en lugar de los círculos', () => {
    expect(CIRCULOS_MAX).toBe(24);
    // `k` clases: las usadas, perdidas y tocables, y las que quedan.
    const de = (k: number, quedan: number) =>
      tarjeta({
        paquete: paquete({
          classes: k,
          quedan,
          circulos: [
            ...Array.from({ length: k - quedan }, (_, i) => ({ estado: 'perdida' as const, bookingId: `p${i}`, puedeDevolver: true })),
            ...Array.from({ length: quedan }, () => ({ estado: 'queda' as const })),
          ],
        }),
        puede: { devolver: true, devolverVencido: true },
      });
    expect(de(24, 6)).toMatchObject({ barra: null, columnas: 8, leyenda: 'tocar' });
    expect(de(24, 6).circulos).toHaveLength(24);
    // 40: lo que le queda de lo que trae, sin círculos ni leyenda (las perdidas se devuelven desde «Sus clases»).
    expect(de(40, 10)).toMatchObject({ circulos: [], columnas: 0, leyenda: null, barra: 25, titulo: 'Le quedan 10' });
    expect(de(30, 1).barra).toBe(3);
  });
  it('los títulos: le queda una, sin clases, vencido, vence hoy, en pausa, el Ilimitado (con su tope del ajuste)', () => {
    const t = (o: Partial<DeLaTarjeta>) => {
      const r = tarjeta(o);
      return [r.titulo, r.sub];
    };
    expect(t({ paquete: paquete({ quedan: 1 }) })).toEqual(['Le queda 1', 'Vence el jueves 31 de diciembre']);
    expect(t({ paquete: paquete({ quedan: 0 }) })).toEqual(['Sin clases', 'Vence el jueves 31 de diciembre']);
    expect(t({ paquete: paquete({ vencido: true, quedan: 0, expiresOn: '2026-12-05' }) })).toEqual(['Se le venció', 'Venció el sábado 5 de diciembre']);
    expect(t({ paquete: paquete({ expiresOn: HOY }) })).toEqual(['Le quedan 3', 'Vence hoy']);
    expect(t({ sena: { tipo: 'en_pausa' } })).toEqual(['En pausa', 'Vence el jueves 31 de diciembre']);
    const ilimitado = paquete({ classes: null, quedan: null, name: 'Ilimitado' });
    expect(t({ paquete: ilimitado })).toEqual(['Sin tope de clases', 'Una clase por día · hasta el jueves 31 de diciembre']);
    // El tope por día es un ajuste (`ilimitadoPorDia`, de 1 a 5): la ficha dice el que hay.
    expect(t({ paquete: ilimitado, reglas: { ...REGLAS, ilimitadoPorDia: 2 } })).toEqual(['Sin tope de clases', '2 clases por día · hasta el jueves 31 de diciembre']);
  });
  it('el Ilimitado lleva la barra llena, como el dibujo (`barra2`, `pct`: 100); vencido y sin pausa, vacía', () => {
    const ilimitado = paquete({ classes: null, quedan: null, name: 'Ilimitado', circulos: [] });
    expect(tarjeta({ paquete: ilimitado })).toMatchObject({ circulos: [], columnas: 0, leyenda: null, barra: 100 });
    expect(tarjeta({ paquete: ilimitado, sena: { tipo: 'en_pausa' } }).barra).toBe(100);
    expect(tarjeta({ paquete: { ...ilimitado, vencido: true, expiresOn: '2026-12-05' } }).barra).toBe(0);
    // Con clases y pocas, círculos y sin barra.
    expect(tarjeta().barra).toBeNull();
  });
  it('lo que espera en fila y lo que está por empezar: un renglón por paquete, cada uno con su ícono y su clave (apartados A, punto 2)', () => {
    const p = (id: string, name: string, startsOn = '2027-01-01') => ({ id, name, classes: 4, startsOn, expiresOn: '2027-02-01', quedan: 4, circulos: [] });
    expect(lineasDeFila({ enFila: [p('a', 'Paquete 4'), p('b', 'Paquete 8')], porEmpezar: [p('c', 'Paquete 12', '2027-01-04')] })).toEqual([
      { id: 'a', icono: 'boleto', texto: 'Después sigue: Paquete 4. Empieza al acabarse este.' },
      { id: 'b', icono: 'boleto', texto: 'Luego sigue: Paquete 8.' },
      { id: 'c', icono: 'calendario', texto: 'Por empezar: Paquete 12, desde el lunes 4 de enero.' },
    ]);
    // El mismo paquete comprado dos veces: el mismo texto, cada uno con su clave (la del paquete).
    const repetidos = lineasDeFila({ enFila: [p('a', 'Paquete 8'), p('b', 'Paquete 8'), p('c', 'Paquete 8')], porEmpezar: [] });
    expect(repetidos[1].texto).toBe(repetidos[2].texto);
    expect(new Set(repetidos.map((l) => l.id)).size).toBe(3);
    expect(lineasDeFila({ enFila: [], porEmpezar: [] })).toEqual([]);
    // Sin paquete hoy, el primero por empezar va en grande en la tarjeta: no se repite abajo; los demás, sí.
    const dos = [p('c', 'Paquete 12', '2027-01-04'), p('d', 'Paquete 8', '2027-02-04')];
    expect(lineasDeFila({ paquete: null, enFila: [], porEmpezar: dos }).map((l) => l.id)).toEqual(['d']);
    expect(lineasDeFila({ paquete: paquete(), enFila: [], porEmpezar: dos }).map((l) => l.id)).toEqual(['c', 'd']);
  });
  it('la etiqueta dice el ajuste con su signo: los círculos son las usadas más las que quedan (apartados A, punto 3)', () => {
    const n = (k: number, usadas = 0) => [
      ...Array.from({ length: usadas }, (_, i) => ({ estado: 'tomada' as const, bookingId: `t${i}` })),
      ...Array.from({ length: k - usadas }, () => ({ estado: 'queda' as const })),
    ];
    expect(tarjeta({ paquete: paquete({ name: '8 clases', quedan: 7, circulos: n(12, 5) }) }).etiqueta).toBe('Su paquete · 8 clases +4');
    expect(tarjeta({ paquete: paquete({ name: '8 clases', quedan: 1, circulos: n(6, 5) }) }).etiqueta).toBe('Su paquete · 8 clases −2');
    expect(tarjeta({ paquete: paquete({ name: '8 clases', quedan: 3, circulos: n(8, 5) }) }).etiqueta).toBe('Su paquete · 8 clases');
    // Vencido no trae las que le quedaban (no se sabe el ajuste por los círculos) y el Ilimitado no cuenta: sin signo.
    expect(tarjeta({ paquete: paquete({ name: '8 clases', vencido: true, quedan: 0, expiresOn: '2026-12-05', circulos: n(5, 5) }) }).etiqueta).toBe('Su paquete · 8 clases');
    expect(tarjeta({ paquete: paquete({ name: 'Ilimitado', classes: null, quedan: null }) }).etiqueta).toBe('Su paquete · Ilimitado');
    // Con más de 24 (la barra) también lo dice.
    expect(tarjeta({ paquete: paquete({ name: '30 clases', classes: 30, quedan: 32, circulos: n(32) }) }).etiqueta).toBe('Su paquete · 30 clases +2');
  });
  it('sin paquete: «Aún sin paquete», sin círculos ni renglón; con uno por empezar, «Por empezar» en grande (apartados A)', () => {
    const sin = paqueteDeLaFicha({ sena: null, paquete: null, porEmpezar: [], reglas: REGLAS }, HOY);
    expect(sin).toEqual({ etiqueta: 'Su paquete', titulo: 'Aún sin paquete', sub: null, circulos: [], columnas: 0, leyenda: null, barra: null });
    const queda = (n: number) => Array.from({ length: n }, () => ({ estado: 'queda' as const }));
    const q = { id: 'q', name: '12 clases', classes: 12, startsOn: '2027-01-04', expiresOn: '2027-02-03', quedan: 12, circulos: queda(12) };
    const por = paqueteDeLaFicha({ sena: null, paquete: null, porEmpezar: [q], reglas: REGLAS }, HOY);
    expect(por).toMatchObject({ etiqueta: 'Su paquete · 12 clases', titulo: 'Por empezar', sub: 'Desde el lunes 4 de enero', columnas: 6, leyenda: null, barra: null });
    expect(por.circulos.map((c) => c.estado)).toEqual(Array(12).fill('queda'));
    // Ajustado antes de empezar: lo dice la etiqueta, como el que usa.
    expect(paqueteDeLaFicha({ sena: null, paquete: null, porEmpezar: [{ ...q, quedan: 14, circulos: queda(14) }], reglas: REGLAS }, HOY).etiqueta).toBe('Su paquete · 12 clases +2');
    // Un Ilimitado por empezar: la barra llena.
    expect(paqueteDeLaFicha({ sena: null, paquete: null, porEmpezar: [{ ...q, name: 'Ilimitado', classes: null, quedan: null, circulos: [] }], reglas: REGLAS }, HOY)).toMatchObject({ titulo: 'Por empezar', circulos: [], barra: 100 });
  });
  it('por empezar con una clase ya reservada en su primer día: la reservada se pinta como en el que usa y no cuenta como ajuste', () => {
    const queda = (n: number) => Array.from({ length: n }, () => ({ estado: 'queda' as const }));
    const q = { id: 'q', name: '12 clases', classes: 12, startsOn: '2026-12-12', expiresOn: '2027-01-11', quedan: 11, circulos: [{ estado: 'reservada' as const, bookingId: 'b1' }, ...queda(11)] };
    const por = paqueteDeLaFicha({ sena: null, paquete: null, porEmpezar: [q], reglas: REGLAS }, HOY);
    expect(por.etiqueta).toBe('Su paquete · 12 clases');
    expect(por.circulos).toHaveLength(12);
    expect(por.circulos[0]).toEqual({ estado: 'reservada', bookingId: 'b1', tocable: false, etiqueta: 'Reservada' });
    expect(por.circulos.slice(1).map((c) => c.estado)).toEqual(Array(11).fill('queda'));
    // Con una reservada y además le quitaron una: el −1 es el ajuste, no la reserva.
    const menos = paqueteDeLaFicha({ sena: null, paquete: null, porEmpezar: [{ ...q, quedan: 10, circulos: q.circulos.slice(0, 11) }], reglas: REGLAS }, HOY);
    expect(menos.etiqueta).toBe('Su paquete · 12 clases −1');
  });
});

describe('la cabecera, la salud y los días para reservar', () => {
  it('«Alumna desde …»', () => {
    expect(alumnaDesde('2025-03-14', HOY)).toBe('Alumna desde marzo de 2025');
    // El año solo si no es este año (el de `Ficha.hoy`), como el dibujo («Alumna desde marzo»).
    expect(alumnaDesde('2026-03-14', HOY)).toBe('Alumna desde marzo');
    expect(alumnaDesde('2026-12-01', HOY)).toBe('Alumna desde diciembre');
    expect(alumnaDesde('2026-01-02', HOY)).toBe('Alumna desde enero');
    // En enero, la de diciembre pasado ya lleva su año.
    expect(alumnaDesde('2026-12-20', '2027-01-03')).toBe('Alumna desde diciembre de 2026');
    expect(alumnaDesde('2027-01-01', '2027-01-03')).toBe('Alumna desde enero');
    expect(alumnaDesde(HOY, HOY)).toBe('Alumna desde hoy');
    expect(alumnaDesde(null, HOY)).toBeNull();
  });
  it('«Alumna desde marzo · 24 clases»: con las que ha tomado (`Ficha.clasesTomadas`; `cabF`, p2-linea.js:140)', () => {
    expect(alumnaDesde('2026-03-14', HOY, 24)).toBe('Alumna desde marzo · 24 clases');
    expect(alumnaDesde('2025-03-14', HOY, 25)).toBe('Alumna desde marzo de 2025 · 25 clases');
    expect(alumnaDesde('2026-03-14', HOY, 1)).toBe('Alumna desde marzo · 1 clase');
    // Sin ninguna tomada, sin la cuenta (el dibujo no dice «0 clases»).
    expect(alumnaDesde('2026-03-14', HOY, 0)).toBe('Alumna desde marzo');
    expect(alumnaDesde(HOY, HOY, 0)).toBe('Alumna desde hoy');
    expect(alumnaDesde(HOY, HOY, 1)).toBe('Alumna desde hoy · 1 clase');
    expect(alumnaDesde(null, HOY, 3)).toBeNull();
  });
  // La seña de la cabecera es `senaDeAlumna` de la tarea 5 (`tests/alumnas-sena.test.ts`).
  it('los renglones de salud (los pinta la tarea 8 en «Sus datos»)', () => {
    expect(renglonesDeSalud(null)).toEqual([]);
    const nada = { lesion: null, embarazo: false, emergencia: null };
    expect(renglonesDeSalud({ ...nada, contesto: true })).toEqual([{ etiqueta: 'Algo que cuidar', valor: 'Nada, según lo que contestó' }]);
    // Sin contestar (o con su permiso retirado): «Algo que cuidar» no sale; a quién llamar, sí.
    expect(renglonesDeSalud({ ...nada, contesto: false })).toEqual([]);
    // El teléfono, como se guarda («+52 …»), sale como lo enseña la app (`displayPhone`: los de México sin la lada).
    expect(renglonesDeSalud({ ...nada, contesto: false, emergencia: { nombre: 'Iván', telefono: '+52 998 111 1166' } })).toEqual([{ etiqueta: 'Si pasa algo, llamar a', valor: 'Iván · 998 111 1166' }]);
    // `saludDe` manda el contacto con el nombre **o** el teléfono (`dia.ts:187`); el que falta llega vacío: sin «·» de más.
    expect(renglonesDeSalud({ ...nada, contesto: false, emergencia: { nombre: '', telefono: '+52 998 111 1166' } })).toEqual([{ etiqueta: 'Si pasa algo, llamar a', valor: '998 111 1166' }]);
    expect(renglonesDeSalud({ ...nada, contesto: false, emergencia: { nombre: 'Iván', telefono: '' } })).toEqual([{ etiqueta: 'Si pasa algo, llamar a', valor: 'Iván' }]);
    // Contestó una sola de las dos preguntas (`contesto: false`): lo que sí dijo que hay que cuidar se enseña siempre.
    expect(renglonesDeSalud({ ...nada, lesion: 'Rodilla derecha', contesto: false })).toEqual([{ etiqueta: 'Algo que cuidar', valor: 'Rodilla derecha' }]);
    expect(renglonesDeSalud({ ...nada, embarazo: true, contesto: false })).toEqual([{ etiqueta: 'Algo que cuidar', valor: 'Embarazo' }]);
    expect(renglonesDeSalud({ lesion: 'Rodilla derecha', embarazo: true, emergencia: { nombre: 'Carmen Ruiz', telefono: '+52 998 111 4410' }, contesto: true })).toEqual([
      { etiqueta: 'Algo que cuidar', valor: 'Rodilla derecha · Embarazo' },
      { etiqueta: 'Si pasa algo, llamar a', valor: 'Carmen Ruiz · 998 111 4410' },
    ]);
  });
  it('los días que ve la alumna: de hoy a hoy + `abreDias` y los que el equipo abrió antes', () => {
    const dias = (abreDias: number, abiertos: string[] = []) => diasParaReservar({ hoy: HOY, reglas: { ...REGLAS, abreDias }, abiertos });
    // Con el ajuste de arranque (7), ocho: hoy y los 7 que siguen, como su horario (`veLaAlumna`).
    expect(dias(7)).toEqual(['2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16']);
    // El número sale del ajuste, no va fijo.
    expect(dias(2)).toEqual(['2026-12-09', '2026-12-10', '2026-12-11']);
    // Los abiertos antes (D-35) van después, en orden; uno que ya cae en la ventana no se repite.
    expect(dias(2, ['2026-12-20', '2026-12-18', '2026-12-10'])).toEqual(['2026-12-09', '2026-12-10', '2026-12-11', '2026-12-18', '2026-12-20']);
    expect(diasParaReservar({ hoy: '2026-12-30', reglas: { ...REGLAS, abreDias: 2 }, abiertos: [] })).toEqual(['2026-12-30', '2026-12-31', '2027-01-01']);
  });
});
