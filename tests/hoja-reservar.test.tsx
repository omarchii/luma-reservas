import { ArrowRightLeft, CalendarPlus } from 'lucide-react';
import type { ReactElement, ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from 'vitest';

vi.mock('@/app/panel/clases/actions', () => ({ buscarAlumnasAction: vi.fn(), quedanAction: vi.fn(), diaAction: vi.fn(), claseAction: vi.fn(), reservarPorAlumnaAction: vi.fn(), cambiarPorAlumnaAction: vi.fn() }));
// Alumnas 15: el registro ya carga sus componentes (y con ellos sus acciones de servidor).
vi.mock('@/app/panel/alumnas/actions', () => ({ alumnaPorCorreoAction: vi.fn(), darDeAltaAction: vi.fn(), fichaAlumnaAction: vi.fn(), paquetesParaVenderAction: vi.fn(), recibirAlumnaAction: vi.fn() }));
vi.mock('@/components/panel/listo', () => ({ avisarListo: vi.fn() }));
// Sin navegador no corre ningún efecto: lo leído se pone aquí (por omisión, cargando, como de verdad al primer pintado).
vi.mock('@/components/panel/use-lectura', () => ({ useLectura: vi.fn((clave: string | null) => (clave === null ? null : { tipo: 'cargando' })) }));
// Qué ícono y qué título pone cada paso. Sin su hoja, el de verdad tampoco pinta nada.
vi.mock('@/components/panel/hoja-d33', async (original) => ({ ...(await original<typeof import('@/components/panel/hoja-d33')>()), CambiaEncabezado: vi.fn(() => null) }));

import { cambiarPorAlumnaAction, claseAction, reservarPorAlumnaAction } from '@/app/panel/clases/actions';
import { CambiaEncabezado } from '@/components/panel/hoja-d33';
import { PasoLlena, PasoSinClases, PasoYaCambiada, PasosReservar, avisarHecho, guardarReserva, type CambioHecho } from '@/components/panel/hoja-reservar';
import { avisarListo } from '@/components/panel/listo';
import { useLectura } from '@/components/panel/use-lectura';
import type { Tx } from '@/db';
import { ClassFullError, NoCreditError, PlaceTakenError, lockOwnBooking } from '@/lib/booking/core';
import { fueraDelPaquete } from '@/lib/booking/decide';
import type { ClaseEquipo, LugarEquipo } from '@/lib/equipo/dia';
import { paraEquipo } from '@/lib/equipo/reservas';
import { GENERIC_ERROR } from '@/lib/messages';
import type { EntradasDeAlumnas } from '@/lib/panel/entradas-alumnas';
import {
  LUGAR_GANADO,
  YA_CANCELADA,
  clasesParaReservar,
  dejaViejo,
  diaConMes,
  diaDeLaClase,
  esSuClase,
  hayLugarLibre,
  laQueSiQuedo,
  pasoTrasFallo,
  primerPaso,
  queDijo,
  textoCambio,
  textoDelBoton,
  textoGanado,
  textoListo,
  textoLugares,
  textoNoQuedo,
  textoQuedoEnOtra,
  textoSinRed,
  textoYaReservadas,
  tituloDelPaso,
  trasFallo,
} from '@/lib/panel/reservar';

const coach = { id: 'c1', name: 'Camila Ruiz', short: 'Cami', first: 'Camila', photo: null };
const libre = (n: number): LugarEquipo => ({ reformer: { id: `rf${n}`, number: n, label: '' }, reserva: null, apartado: false });
const tomado = (n: number, name: string): LugarEquipo => ({
  ...libre(n),
  reserva: { id: `b${n}`, alumna: { id: `s${n}`, name, lastName: 'X' }, status: 'reservada', attendance: null, marcas: { sinClases: false, venceEseDia: false }, salud: null, notaAlumna: null },
});
const acceso = { ver: true, esSuya: false, pasarLista: true, corregirLista: true, salud: false, nota: true, cancelar: true, mover: true, cambiarCoach: true, reservar: true, entrega: true };
const clase = (lugares: LugarEquipo[], c: Partial<ClaseEquipo> = {}): ClaseEquipo => ({
  id: 'k1', localDate: '2026-12-09', time: '10:00', startsAt: new Date('2026-12-09T15:00:00Z'), durationMinutes: 50, status: 'programada', terminada: false,
  cancelReason: null, cancelada: null, movidaDe: null, coach, ocupados: lugares.filter((l) => l.reserva).length, lugares, nota: null, fila: [], ofreceLugar: false, siSeCancela: null, acceso, ...c,
});
const dos = clase([tomado(1, 'Camila'), tomado(2, 'Renata'), tomado(3, 'Valentina'), libre(4), libre(5)]);
const llena = clase([1, 2, 3, 4, 5].map((n) => tomado(n, `A${n}`)));
const ivonne = { id: 's9', name: 'Ivonne', lastName: 'Cruz' };
const vacias: EntradasDeAlumnas = { suFicha: null, Cambiarla: null, VenderYReservar: null, AlumnaNueva: null, LlegoSinReserva: null };
const conTodo: EntradasDeAlumnas = { ...vacias, VenderYReservar: () => null, AlumnaNueva: () => null };
const nada = () => {};
const permisos = new Set(['reservas.alumnas', 'alumnas.alta', 'paquetes.vender'] as const);

describe('los pasos de reservar', () => {
  it('sin alumna, buscarla; sin clase, elegirla; con las dos, el lugar (o «llena»)', () => {
    expect(primerPaso({ alumna: false, clase: dos })).toBe('buscar');
    expect(primerPaso({ alumna: true, clase: null })).toBe('clase');
    expect(primerPaso({ alumna: true, clase: dos })).toBe('lugar');
    expect(primerPaso({ alumna: true, clase: llena })).toBe('llena');
  });
  it('un lugar apartado para la lista de espera no está libre', () => {
    expect(hayLugarLibre(clase([tomado(1, 'A'), { ...libre(2), apartado: true }]))).toBe(false);
  });
  it('las clases del día que se pueden reservar, por hora', () => {
    const tarde = clase([libre(1)], { id: 'k2', time: '19:00' });
    const ya = clase([libre(1)], { id: 'k3', time: '08:00', terminada: true });
    const cancelada = clase([libre(1)], { id: 'k4', time: '09:00', status: 'cancelada' });
    const sinPermiso = clase([libre(1)], { id: 'k5', time: '11:00', acceso: { ...acceso, reservar: false } });
    expect(clasesParaReservar([tarde, ya, cancelada, sinPermiso, dos]).map((c) => c.id)).toEqual(['k1', 'k2']);
  });
});

describe('lo que dice el servidor', () => {
  it('se reconoce con los errores de verdad', () => {
    expect(queDijo(new PlaceTakenError().message)).toBe('ganado');
    expect(queDijo(new ClassFullError().message)).toBe('llena');
    expect(queDijo(paraEquipo(new NoCreditError().message))).toBe('sin-clases');
    expect(queDijo('Ya tiene lugar en esta clase.')).toBe('otro');
    // Al cambiarla, lo que no cubre su paquete es un error con su texto, no «sin clases».
    expect(queDijo(paraEquipo(fueraDelPaquete([], '2026-12-09', {}, { ilimitadoPorDia: 1 }, '2026-12-09')!))).toBe('otro');
  });
  it('tras el fallo: ganado vuelve al lugar si queda alguno; si no, llena', () => {
    expect(pasoTrasFallo('ganado', dos)).toBe('lugar');
    expect(pasoTrasFallo('ganado', llena)).toBe('llena');
    expect(pasoTrasFallo('sin-clases', dos)).toBe('sin-clases');
    expect(pasoTrasFallo('otro', dos)).toBe('lugar');
  });
  describe('qué hace la hoja con cada fallo', () => {
    const p = { clase: dos, numero: 4, cambiar: false };
    const ganado = { message: LUGAR_GANADO, q: 'ganado' } as const;
    const seLleno = { message: new ClassFullError().message, q: 'llena' } as const;
    const releida = clase([...dos.lugares.slice(0, 3), tomado(4, 'Paula'), libre(5)]);
    it('lugar ganado: la clase vuelta a leer, sin el elegido y «Alguien acaba de tomar el lugar 4.»', () => {
      expect(trasFallo({ ...ganado, leida: releida }, p)).toEqual({ paso: 'lugar', clase: releida, soltar: true, error: textoGanado(4) });
      expect(trasFallo({ ...ganado, leida: null }, p)).toEqual({ paso: 'lugar', clase: dos, soltar: true, error: textoGanado(4) });
      expect(trasFallo({ ...ganado, leida: llena }, p)).toEqual({ paso: 'llena', clase: llena, soltar: true, error: null });
    });
    it('llena: nunca se queda callada (sin volver a leerla, «llena»; si ya se soltó un lugar, a elegir otro)', () => {
      expect(trasFallo({ ...seLleno, leida: llena }, p)).toEqual({ paso: 'llena', clase: llena, soltar: true, error: null });
      expect(trasFallo({ ...seLleno, leida: null }, p)).toEqual({ paso: 'llena', clase: dos, soltar: true, error: null });
      expect(trasFallo({ ...seLleno, leida: releida }, p)).toEqual({ paso: 'lugar', clase: releida, soltar: true, error: textoGanado(4) });
    });
    it('sin clases: su paso, con el lugar elegido (lo usa «Vender un paquete»); al cambiarla, solo el error', () => {
      const g = { q: 'sin-clases', message: 'No le quedan clases para este día.', leida: null } as const;
      expect(trasFallo(g, p)).toEqual({ paso: 'sin-clases', clase: dos, soltar: false, error: null });
      expect(trasFallo(g, { ...p, cambiar: true })).toEqual({ paso: 'lugar', clase: dos, soltar: false, error: g.message });
    });
    it('otro: lo que dijo el servidor, con lo elegido intacto', () => {
      expect(trasFallo({ q: 'otro', message: 'Ya tiene lugar en esta clase.', leida: null }, p)).toEqual({ paso: 'lugar', clase: dos, soltar: false, error: 'Ya tiene lugar en esta clase.' });
    });
  });
  it('después de un intento que no salió, lo de atrás se vuelve a leer solo si pudo cambiar', () => {
    const fallo = (q: 'ganado' | 'llena' | 'sin-clases' | 'otro', message: string) => dejaViejo({ tipo: 'fallo', q, message });
    expect(dejaViejo({ tipo: 'sin-red' })).toBe(true);
    expect(fallo('ganado', LUGAR_GANADO)).toBe(true);
    expect(fallo('otro', 'No encontramos esa clase.')).toBe(true);
    expect(fallo('sin-clases', 'No le quedan clases para este día.')).toBe(false);
    // El servidor anda mal: volver a leer podría tumbar la pantalla.
    expect(fallo('otro', GENERIC_ERROR)).toBe(false);
  });
  it('los textos', () => {
    expect(textoGanado(4)).toBe('Alguien acaba de tomar el lugar 4. Elige otro.');
    expect(textoListo('Ivonne', 4, '10:00')).toBe('Listo. Ivonne quedó en el lugar 4 de las 10:00 AM.');
    expect(textoLugares(dos)).toBe('Quedan 2 lugares');
    expect(textoLugares(clase([tomado(1, 'A'), libre(2)]))).toBe('Queda 1 lugar');
    expect(textoLugares(llena)).toBe('Llena');
    expect(diaDeLaClase('2026-12-09', '2026-12-09')).toBe('Hoy, miércoles 9');
    expect(diaDeLaClase('2026-12-10', '2026-12-09')).toBe('Jueves 10');
    // Si cerraron la hoja mientras guardaba, se dice afuera y con su nombre.
    expect(textoNoQuedo(false, 'Ivonne', 'Esta clase está llena.')).toBe('No se pudo reservar a Ivonne. Esta clase está llena.');
    expect(textoNoQuedo(true, 'Sofía', 'Esta clase está llena.')).toBe('No se pudo cambiar a Sofía. Esta clase está llena.');
    // Ya sin la hoja no hay qué elegir: sin «Elige otro.».
    expect(textoNoQuedo(false, 'Ivonne', LUGAR_GANADO)).toBe('No se pudo reservar a Ivonne. Alguien acaba de tomar ese lugar.');
    expect(textoNoQuedo(false, 'Ivonne', null)).toBe('No se pudo reservar a Ivonne. Revisa tu internet y vuelve a intentar.');
    expect(textoNoQuedo(true, 'Sofía', null)).toBe('No se pudo cambiar a Sofía. Revisa tu internet y vuelve a intentar.');
  });
});

describe('la hoja de reservar', () => {
  // La hoja lee la fecha de hoy: fija en el día de la clase, o el 10 de diciembre la pista dice «Hoy» en vez de «Jue 10».
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-09T14:00:00Z') });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('desde una clase y sin alumna: el boleto y buscarla; «Es una alumna nueva» solo si Alumnas la puso', () => {
    const sin = renderToStaticMarkup(<PasosReservar dia="2026-12-09" clase={dos} permisos={permisos} cerrar={nada} entradas={vacias} />);
    expect(sin).toContain('10:00 AM');
    expect(sin).toContain('¿Para quién?');
    // El paso de buscar lleva su marca (`data-buscar`, para el teclado y la muestra); los demás pasos no.
    expect(sin).toContain('data-buscar=""');
    expect(sin).not.toContain('Es una alumna nueva');
    expect(renderToStaticMarkup(<PasosReservar dia="2026-12-09" clase={dos} permisos={permisos} cerrar={nada} entradas={conTodo} />)).toContain('Es una alumna nueva');
    // Con su entrada pero sin `alumnas.alta`, no sale (el servidor la rechazaría al final).
    const sinAlta = new Set(['reservas.alumnas', 'paquetes.vender'] as const);
    expect(renderToStaticMarkup(<PasosReservar dia="2026-12-09" clase={dos} permisos={sinAlta} cerrar={nada} entradas={conTodo} />)).not.toContain('Es una alumna nueva');
  });
  it('desde la ficha (`dias`): la pista del día arriba de las clases', () => {
    const html = renderToStaticMarkup(<PasosReservar dia="2026-12-09" dias={['2026-12-09', '2026-12-10', '2026-12-11']} alumna={ivonne} permisos={permisos} cerrar={nada} entradas={vacias} />);
    expect(html).toContain('role="radiogroup"');
    expect(html.match(/role="radio"/g)).toHaveLength(3);
    expect(html).toContain('Jue 10');
    expect(html).not.toContain('data-buscar');
  });
  it('con más de cinco días: flechas, y la de antes apagada en el primero', () => {
    const dias = Array.from({ length: 8 }, (_, i) => `2026-12-${String(9 + i).padStart(2, '0')}`);
    const html = renderToStaticMarkup(<PasosReservar dia="2026-12-09" dias={dias} alumna={ivonne} permisos={permisos} cerrar={nada} entradas={vacias} />);
    expect(html).not.toContain('role="radiogroup"');
    expect(html).toMatch(/<button[^>]*aria-disabled="true"[^>]*aria-label="El día anterior"|<button[^>]*aria-label="El día anterior"[^>]*aria-disabled="true"/);
    expect(html).toContain('aria-label="El día siguiente"');
  });
  it('con alumna y clase: los cinco lugares, el aviso a la alumna y el botón apagado hasta elegir', () => {
    const html = renderToStaticMarkup(<PasosReservar dia="2026-12-09" clase={dos} alumna={ivonne} permisos={permisos} cerrar={nada} entradas={vacias} />);
    expect(html.match(/type="radio"/g)).toHaveLength(5);
    expect(html).toContain('Le avisamos a Ivonne en su app y por correo.');
    // Para el lector, el paso se llama por lo que pregunta. Vino con su alumna y su clase: ni «Cambiar» ni «Regresar».
    expect(html).toMatch(/<div role="group" aria-label="¿En qué lugar\?"/);
    expect(html).not.toContain('Cambiar de alumna');
    expect(html).not.toContain('Regresar');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>[\s\S]*?Elige un lugar/);
  });
  it('en celular, un solo renglón de apoyo: con «Usa 1 clase…», «Le avisamos…» solo en computadora; sin él, siempre', () => {
    const lectura = vi.mocked(useLectura);
    const antes = lectura.getMockImplementation()!;
    lectura.mockImplementation(((clave: string | null) =>
      clave === null ? null : clave.startsWith('s9|') ? { tipo: 'lista', datos: { s9: { tipo: 'clases', paquete: '12 clases', quedan: 11 } } } : { tipo: 'cargando' }) as typeof antes);
    try {
      const html = renderToStaticMarkup(<PasosReservar dia="2026-12-09" clase={dos} alumna={ivonne} permisos={permisos} cerrar={nada} entradas={vacias} />);
      expect(html).toContain('Usa 1 clase de su paquete; le quedarán 10.');
      expect(html).toMatch(/<div class="max-lg:hidden"><p[^>]*>(?:(?!<\/p>)[\s\S])*Le avisamos a Ivonne en su app y por correo\./);
    } finally {
      lectura.mockImplementation(antes);
    }
    // Sin «Usa 1 clase…» (cargando, o un Ilimitado), el aviso es el único y sale también en celular.
    const solo = renderToStaticMarkup(<PasosReservar dia="2026-12-09" clase={dos} alumna={ivonne} permisos={permisos} cerrar={nada} entradas={vacias} />);
    expect(solo).not.toMatch(/max-lg:hidden"><p[^>]*>(?:(?!<\/p>)[\s\S])*Le avisamos/);
    expect(solo).toContain('Le avisamos a Ivonne en su app y por correo.');
  });
  it('una clase llena: «Esta clase ya está llena»', () => {
    const html = renderToStaticMarkup(<PasosReservar dia="2026-12-09" clase={llena} alumna={ivonne} permisos={permisos} cerrar={nada} entradas={vacias} />);
    expect(html).toContain('Esta clase ya está llena');
    expect(html).toContain('Ver las clases de este día');
  });
  it('sin clases (crítica 1, 2026-12-15): «Sin clases para este día», sin renglón; con vender, solo «Vender un paquete»; sin él, el aviso solo', () => {
    const con = renderToStaticMarkup(<PasoSinClases conVender alVender={nada} />);
    expect(con).toMatch(/<h3[^>]*>Sin clases para este día<\/h3>/);
    expect(con).not.toMatch(/<p[\s>]/); // sin renglón (el ícono trae `<path`)
    expect(con).toContain('Vender un paquete');
    expect(con).not.toContain('Venderle');
    expect(con).not.toContain('Elegir a otra alumna');
    expect(con.match(/<button/g)).toHaveLength(1);
    const sin = renderToStaticMarkup(<PasoSinClases conVender={false} alVender={nada} />);
    expect(sin).toContain('Sin clases para este día');
    expect(sin).not.toContain('<button');
    expect(sin).not.toContain('necesita un paquete');
    // El título y el motivo del caso 11 se reparten parejo (m-tro h3 y p, linea.css:411-412); con vender, no.
    expect(con).not.toContain('text-balance');
    const motivo = renderToStaticMarkup(<PasoSinClases conVender={false} motivo="Su paquete está en pausa; ella puede quitarla desde su app." alVender={nada} />);
    expect(motivo).toMatch(/<p class="[^"]*text-balance[^"]*">Su paquete está en pausa/);
    expect(motivo).toMatch(/<h3 class="[^"]*text-balance[^"]*">Sin clases para este día/);
    expect(motivo).not.toContain('<button');
    // «Llegó sin reserva» sigue con «Elegir a otra alumna» (no lo tocó la crítica 1).
    expect(renderToStaticMarkup(<PasoSinClases conVender={false} alVender={nada} alOtra={nada} />)).toContain('Elegir a otra alumna');
  });
  it('llena, sola: lo que dice y sus dos botones', () => {
    const html = renderToStaticMarkup(<PasoLlena alVerClases={nada} alOtra={nada} />);
    expect(html).toMatch(/Esta clase ya está llena[\s\S]*Ver las clases de este día[\s\S]*Elegir a otra alumna/);
  });
});

describe('desde la ficha («Reservarle», J del dibujo de lo apartado, 2026-12-12)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-09T14:00:00Z') });
  });
  afterEach(() => {
    vi.useRealTimers();
  });
  const ficha = (reservadas: { localDate: string; time: string }[]) => ({ reservadas });

  it('el día lleva el mes solo si es otro mes (punto 15)', () => {
    expect(diaConMes('2026-12-09', '2026-12-09')).toBe('Hoy, miércoles 9');
    expect(diaConMes('2026-12-19', '2026-12-09')).toBe('Sábado 19');
    expect(diaConMes('2027-01-02', '2026-12-28')).toBe('Sábado 2 de enero');
  });
  it('lo que ya tiene reservado: las dos próximas con día y hora, y «y N más» (punto 16)', () => {
    expect(textoYaReservadas([], '2026-12-12')).toBeNull();
    expect(textoYaReservadas([{ localDate: '2026-12-14', time: '09:00' }, { localDate: '2026-12-12', time: '18:00' }], '2026-12-12')).toBe('Hoy 6:00 PM · Lun 14, 9:00 AM');
    const cuatro = [
      { localDate: '2026-12-12', time: '18:00' },
      { localDate: '2026-12-14', time: '09:00' },
      { localDate: '2026-12-16', time: '08:00' },
      { localDate: '2027-01-02', time: '08:00' },
    ];
    expect(textoYaReservadas(cuatro, '2026-12-12')).toBe('Hoy 6:00 PM · Lun 14, 9:00 AM y 2 más');
    expect(textoYaReservadas([{ localDate: '2027-01-02', time: '08:00' }], '2026-12-30')).toBe('Sáb 2 ene, 8:00 AM');
  });
  it('el título del lugar: «¿En qué lugar?» desde la ficha; en Clases, el de siempre', () => {
    expect(tituloDelPaso('lugar', null, true)).toBe('¿En qué lugar?');
    expect(tituloDelPaso('clase', null, true)).toBe('¿A qué clase?');
    expect(tituloDelPaso('lugar', null)).toBe('Reservar por una alumna');
  });
  it('paso 1: en su renglón, lo que ya tiene reservado con su ícono; sin reservas, nada', () => {
    vi.mocked(useLectura).mockReturnValueOnce({ tipo: 'lista', datos: [dos] });
    const html = renderToStaticMarkup(
      <PasosReservar dia="2026-12-09" dias={['2026-12-09', '2026-12-10']} alumna={ivonne} deLaFicha={ficha([{ localDate: '2026-12-09', time: '18:00' }, { localDate: '2026-12-14', time: '09:00' }])} permisos={permisos} cerrar={nada} entradas={vacias} />,
    );
    expect(html).toMatch(/lucide-calendar-check[\s\S]*?Hoy 6:00 PM · Lun 14, 9:00 AM/);
    vi.mocked(useLectura).mockReturnValueOnce({ tipo: 'lista', datos: [dos] });
    const sin = renderToStaticMarkup(<PasosReservar dia="2026-12-09" dias={['2026-12-09', '2026-12-10']} alumna={ivonne} deLaFicha={ficha([])} permisos={permisos} cerrar={nada} entradas={vacias} />);
    expect(sin).not.toContain('lucide-calendar-check');
  });
  it('las flechas de los días: con el mes si el día es de otro mes (también al cambiarla)', () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-28T14:00:00Z') });
    const dias = ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03'];
    expect(renderToStaticMarkup(<PasosReservar dia="2027-01-02" dias={dias} alumna={ivonne} deLaFicha={ficha([])} permisos={permisos} cerrar={nada} entradas={vacias} />)).toMatch(/aria-live="polite"[^>]*>Sábado 2 de enero</);
    expect(renderToStaticMarkup(<PasosReservar dia="2026-12-30" dias={dias} alumna={ivonne} deLaFicha={ficha([])} permisos={permisos} cerrar={nada} entradas={vacias} />)).toMatch(/aria-live="polite"[^>]*>Miércoles 30</);
  });
  it('paso 1, un día sin clases: «No hay clases que reservar» (igual que la app)', () => {
    vi.mocked(useLectura).mockReturnValueOnce({ tipo: 'lista', datos: [] });
    const html = renderToStaticMarkup(<PasosReservar dia="2026-12-09" dias={['2026-12-09', '2026-12-10']} alumna={ivonne} deLaFicha={ficha([])} permisos={permisos} cerrar={nada} entradas={vacias} />);
    expect(html).toContain('No hay clases que reservar');
  });
  it('paso 2: «¿En qué lugar?» sin ícono y sin su renglón (punto 17); el día con mes si es otro mes', () => {
    const encabezado = vi.mocked(CambiaEncabezado);
    encabezado.mockClear();
    const enero = { ...dos, localDate: '2027-01-02' };
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-28T14:00:00Z') });
    const html = renderToStaticMarkup(<PasosReservar dia="2027-01-02" dias={['2026-12-28', '2027-01-02']} clase={enero} alumna={ivonne} deLaFicha={ficha([])} permisos={permisos} cerrar={nada} entradas={vacias} />);
    expect(encabezado.mock.calls.at(-1)![0]).toMatchObject({ icono: null, titulo: '¿En qué lugar?' });
    expect(html).not.toContain('Ivonne Cruz');
    expect(html).toContain('Sábado 2 de enero');
    // En Clases (sin `deLaFicha` ni `dias`), igual que siempre: con ícono, su renglón y sin el mes.
    encabezado.mockClear();
    const clases = renderToStaticMarkup(<PasosReservar dia="2027-01-02" clase={enero} alumna={ivonne} permisos={permisos} cerrar={nada} entradas={vacias} />);
    expect(encabezado.mock.calls.at(-1)![0]).toMatchObject({ titulo: 'Reservar por una alumna' });
    expect(encabezado.mock.calls.at(-1)![0].icono).not.toBeNull();
    expect(clases).toContain('Ivonne Cruz');
    expect(clases).not.toContain('de enero');
  });
});

describe('la lista de clases', () => {
  const deElla = (id: string, time: string, bookingId: string): ClaseEquipo => {
    const l = tomado(2, 'Ivonne');
    return clase([tomado(1, 'Camila'), { ...l, reserva: { ...l.reserva!, id: bookingId, alumna: ivonne } }, libre(3)], { id, time });
  };
  const botones = (clases: ClaseEquipo[], cambiar?: { bookingId: string; studentId: string }) => {
    vi.mocked(useLectura).mockReturnValueOnce({ tipo: 'lista', datos: clases });
    const html = renderToStaticMarkup(<PasosReservar dia="2026-12-09" alumna={ivonne} cambiar={cambiar} permisos={permisos} cerrar={nada} entradas={vacias} />);
    return [...html.matchAll(/<li>(<button[\s\S]*?<\/button>)<\/li>/g)].map((m) => m[1]);
  };
  it('donde ella ya tiene lugar no se elige y lo dice; las demás, sí', () => {
    const [suya, otra] = botones([deElla('k1', '10:00', 'b-suya'), { ...dos, id: 'k2', time: '18:00' }]);
    expect(suya).toMatch(/^<button[^>]*disabled=""/);
    expect(suya).toContain('Ya tiene lugar');
    expect(suya).not.toContain('Queda 1 lugar');
    expect(otra).not.toMatch(/^<button[^>]*disabled=""/);
    expect(otra).toContain('Quedan 2 lugares');
  });
  it('al cambiarla: la que deja dice «Aquí está»; otra donde también tiene lugar, «Ya tiene lugar»', () => {
    const [deja, otra] = botones([deElla('k1', '10:00', 'b-suya'), deElla('k2', '18:00', 'b-otra')], { bookingId: 'b-suya', studentId: 's9' });
    for (const b of [deja, otra]) expect(b).toMatch(/^<button[^>]*disabled=""/);
    expect(deja).toContain('Aquí está');
    expect(deja).not.toContain('Ya tiene lugar');
    expect(otra).toContain('Ya tiene lugar');
  });
});

// Cambio aceptado 25 (2026-12-09): «Cambiarla» de Alumnas usa estos pasos con `cambiar` (bloque 2, `cambiarP`, p2-linea.js:334-352).
describe('cambiarla de clase (`cambiar`)', () => {
  it('los textos del bloque 2, no los de reservar', () => {
    expect(tituloDelPaso('clase', { nombre: 'Sofía' })).toBe('Cambiar a Sofía de clase');
    expect(tituloDelPaso('lugar', { nombre: 'Sofía' })).toBe('¿En qué lugar?');
    expect(tituloDelPaso('clase', null)).toBe('¿A qué clase?');
    expect(tituloDelPaso('lugar', null)).toBe('Reservar por una alumna');
    expect(textoDelBoton({ cambiar: true, guardando: false, numero: 4 })).toBe('Pasarla al lugar 4');
    expect(textoDelBoton({ cambiar: true, guardando: true, numero: 4 })).toBe('Cambiándola…');
    expect(textoDelBoton({ cambiar: false, guardando: false, numero: 4 })).toBe('Reservar en el lugar 4');
    expect(textoDelBoton({ cambiar: false, guardando: true, numero: 4 })).toBe('Reservando…');
    expect(textoDelBoton({ cambiar: true, guardando: false, numero: null })).toBe('Elige un lugar');
    expect(textoCambio('Sofía', 4, '10:00')).toBe('Listo. Sofía pasó a las 10:00 AM, lugar 4.');
    // La clase donde ya está (su reserva en uno de los lugares) dice «Aquí está» y no se elige.
    expect(esSuClase(dos, 'b2')).toBe(true);
    expect(esSuClase(dos, 'b9')).toBe(false);
  });
  it('al elegir la clase: «Es la misma clase de su paquete: no usa otra.» y «No, dejarla donde está»; sin `cambiar`, ninguno', () => {
    const con = renderToStaticMarkup(<PasosReservar dia="2026-12-09" alumna={ivonne} cambiar={{ bookingId: 'b2', studentId: 's9' }} permisos={permisos} cerrar={nada} entradas={vacias} />);
    // A la vista: va con los botones, que se quedan fijos abajo si la lista no cabe (Fable, dif. 13).
    expect(con).toMatch(/data-botones=""[^>]*>[\s\S]*Es la misma clase de su paquete: no usa otra\.[\s\S]*No, dejarla donde está/);
    const sin = renderToStaticMarkup(<PasosReservar dia="2026-12-09" alumna={ivonne} permisos={permisos} cerrar={nada} entradas={vacias} />);
    expect(sin).not.toContain('Es la misma clase de su paquete');
    expect(sin).not.toContain('No, dejarla donde está');
  });
  it('el ícono: las dos flechas solo en el primer paso; en el del lugar, ninguno. Sin `cambiar`, el de reservar en todos', () => {
    const enc = vi.mocked(CambiaEncabezado);
    const icono = <ArrowRightLeft />;
    const cambiar = { bookingId: 'b-suya', studentId: 's9', icono };
    enc.mockClear();
    renderToStaticMarkup(<PasosReservar dia="2026-12-09" alumna={ivonne} cambiar={cambiar} permisos={permisos} cerrar={nada} entradas={vacias} />);
    expect(enc.mock.lastCall![0]).toMatchObject({ icono, titulo: 'Cambiar a Ivonne de clase' });
    enc.mockClear();
    renderToStaticMarkup(<PasosReservar dia="2026-12-09" clase={dos} alumna={ivonne} cambiar={cambiar} permisos={permisos} cerrar={nada} entradas={vacias} />);
    expect(enc.mock.lastCall![0]).toMatchObject({ icono: null, titulo: '¿En qué lugar?' });
    for (const p of [{}, { clase: dos }, { clase: dos, alumna: ivonne }]) {
      enc.mockClear();
      renderToStaticMarkup(<PasosReservar dia="2026-12-09" {...p} permisos={permisos} cerrar={nada} entradas={vacias} />);
      expect((enc.mock.lastCall![0].icono as ReactElement).type).toBe(CalendarPlus);
    }
  });
  it('bajo su nombre, su clase de ahora; en el paso del lugar, sin su renglón y el boleto dice con quién', () => {
    const cambiar = { bookingId: 'b-suya', studentId: 's9', suClase: 'Hoy a las 9:00 AM · lugar 1' };
    const clase1 = renderToStaticMarkup(<PasosReservar dia="2026-12-09" alumna={ivonne} cambiar={cambiar} permisos={permisos} cerrar={nada} entradas={vacias} />);
    expect(clase1).toMatch(/Ivonne Cruz<\/b><span[^>]*>Hoy a las 9:00 AM · lugar 1<\/span>/);
    const lugar = renderToStaticMarkup(<PasosReservar dia="2026-12-09" clase={dos} alumna={ivonne} cambiar={cambiar} permisos={permisos} cerrar={nada} entradas={vacias} />);
    expect(lugar).not.toContain('Ivonne Cruz');
    expect(lugar).toContain('Con Cami');
    expect(lugar).not.toContain('Quedan 2 lugares');
    // Al reservar, como siempre: su renglón y cuántos lugares quedan.
    const reservar = renderToStaticMarkup(<PasosReservar dia="2026-12-09" clase={dos} alumna={ivonne} permisos={permisos} cerrar={nada} entradas={vacias} />);
    expect(reservar).toContain('Ivonne Cruz');
    expect(reservar).toContain('Quedan 2 lugares');
    expect(reservar).not.toContain('Con Cami');
  });
  it('en una clase llena no se ofrece otra alumna: se está cambiando a ella', () => {
    const html = renderToStaticMarkup(<PasosReservar dia="2026-12-09" clase={llena} alumna={ivonne} cambiar={{ bookingId: 'b2', studentId: 's9' }} permisos={permisos} cerrar={nada} entradas={vacias} />);
    expect(html).toContain('Ver las clases de este día');
    expect(html).not.toContain('Elegir a otra alumna');
  });
  it('al salir bien: con `alCambiar` no avisa y le pasa la reserva nueva (el «Deshacer» de «Cambiarla»); sin él, el «Listo»', () => {
    expectTypeOf<CambioHecho>().toEqualTypeOf<{ bookingId: string; reformerNumber: number; time: string }>();
    expectTypeOf<NonNullable<Parameters<typeof PasosReservar>[0]['cambiar']>>().toEqualTypeOf<{
      bookingId: string;
      studentId: string;
      alCambiar?: (r: CambioHecho) => void;
      alDejarla?: () => void;
      icono?: ReactNode;
      suClase?: string;
    }>();
    const listo = vi.mocked(avisarListo);
    listo.mockClear();
    const alCambiar = vi.fn();
    avisarHecho({ bookingId: 'b-nueva', reformerNumber: 4 }, { nombre: 'Sofía', time: '10:00', cambiar: { alCambiar } });
    expect(alCambiar).toHaveBeenCalledWith({ bookingId: 'b-nueva', reformerNumber: 4, time: '10:00' });
    expect(listo).not.toHaveBeenCalled();
    avisarHecho({ bookingId: 'b-nueva', reformerNumber: 4 }, { nombre: 'Sofía', time: '10:00', cambiar: {} });
    expect(listo).toHaveBeenLastCalledWith('Listo. Sofía pasó a las 10:00 AM, lugar 4.');
    avisarHecho({ bookingId: 'b-nueva', reformerNumber: 4 }, { nombre: 'Ivonne', time: '10:00' });
    expect(listo).toHaveBeenLastCalledWith('Listo. Ivonne quedó en el lugar 4 de las 10:00 AM.');
  });
});

// Cambio aceptado 26 (2026-12-09): sin red, la acción lanza; en React 19, rechazada dentro de la transición, subiría al
// `error.tsx`. `guardarReserva` no rechaza: da `sin-red` y la hoja dice «No se pudo …» con lo elegido intacto.
describe('sin red', () => {
  it('si se cae al cambiarla o al volver a leer tras «lugar ganado», da `sin-red` y no rechaza; con red, lo de siempre', async () => {
    const sinRed = new TypeError('Failed to fetch');
    const ids = { studentId: 's9', classId: 'k1', reformerId: 'rf4' };
    vi.mocked(cambiarPorAlumnaAction).mockRejectedValueOnce(sinRed);
    await expect(guardarReserva({ ...ids, cambiar: { bookingId: 'b2', studentId: 's9' } })).resolves.toEqual({ tipo: 'sin-red' });
    vi.mocked(reservarPorAlumnaAction).mockResolvedValueOnce({ ok: false, message: LUGAR_GANADO });
    vi.mocked(claseAction).mockRejectedValueOnce(sinRed);
    await expect(guardarReserva(ids)).resolves.toEqual({ tipo: 'sin-red' });
    vi.mocked(reservarPorAlumnaAction).mockResolvedValueOnce({ ok: false, message: LUGAR_GANADO });
    vi.mocked(claseAction).mockResolvedValueOnce({ ok: true, data: dos });
    await expect(guardarReserva(ids)).resolves.toEqual({ tipo: 'fallo', q: 'ganado', message: LUGAR_GANADO, leida: dos });
    expect(textoSinRed(true)).toBe('No se pudo cambiar. Revisa tu internet y vuelve a intentar.');
    expect(textoSinRed(false)).toBe('No se pudo reservar. Revisa tu internet y vuelve a intentar.');
  });
});

// La reserva se guardó y se cortó la respuesta: el reintento da «Ya tiene lugar…» (o «Esta reserva ya está cancelada.»).
describe('el reintento de una que sí se guardó', () => {
  const ella = (n: number, id = 'b-nueva', studentId = 's9'): LugarEquipo => {
    const l = tomado(n, 'Ivonne');
    return { ...l, reserva: { ...l.reserva!, id, alumna: { ...l.reserva!.alumna, id: studentId } } };
  };
  const en = (l: LugarEquipo, c: Partial<ClaseEquipo> = {}) => clase([...dos.lugares.filter((x) => x.reformer.number !== l.reformer.number), l], c);
  const perdido = { studentId: 's9', classId: 'k1', reformerId: 'rf4', antes: [] as string[] };
  const ids = { studentId: 's9', classId: 'k1', reformerId: 'rf4' };
  const YA = { ok: false, message: 'Ya tiene lugar en esta clase.' } as const;
  const CANCELADA = { ok: false, message: 'Esta reserva ya está cancelada.' } as const;

  it('cuál es: de ella, en el lugar que se pidió y que no tenía antes', () => {
    expect(laQueSiQuedo(en(ella(4)), 's9', [perdido])).toEqual({ bookingId: 'b-nueva', reformerNumber: 4 });
    expect(laQueSiQuedo(dos, 's9', [perdido])).toBeNull();
    expect(laQueSiQuedo(en(ella(4, 'b-x', 'otra')), 's9', [perdido])).toBeNull();
    // Ya la tenía de antes: se veía al abrir la clase, o está en un lugar que aquí no se pidió (la hizo ella en su app).
    expect(laQueSiQuedo(en(ella(4, 'b-vieja')), 's9', [{ ...perdido, antes: ['b-vieja'] }])).toBeNull();
    expect(laQueSiQuedo(en(ella(5, 'b-suya')), 's9', [perdido])).toBeNull();
    // Lo perdido era de otra alumna o de otra clase.
    expect(laQueSiQuedo(en(ella(4)), 's9', [{ ...perdido, studentId: 's1' }])).toBeNull();
    expect(laQueSiQuedo(en(ella(4)), 's9', [{ ...perdido, classId: 'k2' }])).toBeNull();
  });
  it('al reservar: cuenta como hecha, aunque entre medio eligiera otro lugar', async () => {
    for (const reformerId of ['rf4', 'rf5']) {
      vi.mocked(reservarPorAlumnaAction).mockResolvedValueOnce(YA);
      vi.mocked(claseAction).mockResolvedValueOnce({ ok: true, data: en(ella(4)) });
      await expect(guardarReserva({ ...ids, reformerId, perdidos: [perdido] })).resolves.toEqual({ tipo: 'hecho', data: { bookingId: 'b-nueva', reformerNumber: 4 }, recuperada: true });
    }
  });
  it('si ya tenía lugar de antes, o no hubo corte, se dice lo del servidor (sin corte, ni se vuelve a leer)', async () => {
    const dicho = { tipo: 'fallo', q: 'otro', message: YA.message, leida: null };
    vi.mocked(reservarPorAlumnaAction).mockResolvedValueOnce(YA);
    vi.mocked(claseAction).mockResolvedValueOnce({ ok: true, data: en(ella(4, 'b-vieja')) });
    await expect(guardarReserva({ ...ids, perdidos: [{ ...perdido, antes: ['b-vieja'] }] })).resolves.toEqual(dicho);
    vi.mocked(claseAction).mockClear();
    vi.mocked(reservarPorAlumnaAction).mockResolvedValueOnce(YA);
    await expect(guardarReserva({ ...ids, perdidos: [] })).resolves.toEqual(dicho);
    expect(claseAction).not.toHaveBeenCalled();
  });
  it('al cambiarla: la nueva, no la que dejó', async () => {
    const cambiar = { bookingId: 'b-de-antes', studentId: 's9' };
    vi.mocked(cambiarPorAlumnaAction).mockResolvedValueOnce(CANCELADA);
    vi.mocked(claseAction).mockResolvedValueOnce({ ok: true, data: en(ella(4)) });
    await expect(guardarReserva({ ...ids, cambiar, perdidos: [perdido] })).resolves.toEqual({ tipo: 'hecho', data: { bookingId: 'b-nueva', reformerNumber: 4 }, recuperada: true });
    expect(laQueSiQuedo(en(ella(4, 'b-de-antes')), 's9', [perdido], 'b-de-antes')).toBeNull();
  });
  it('al cambiarla, si la que se guardó fue otra clase: no es `hecho` (no es la que se acaba de pedir), dice cuál', async () => {
    const cambiar = { bookingId: 'b-de-antes', studentId: 's9' };
    vi.mocked(claseAction).mockClear();
    vi.mocked(cambiarPorAlumnaAction).mockResolvedValueOnce(CANCELADA);
    vi.mocked(claseAction).mockResolvedValueOnce({ ok: true, data: en(ella(4), { localDate: '2026-12-10', time: '09:00' }) });
    await expect(guardarReserva({ ...ids, classId: 'k2', cambiar, perdidos: [perdido] })).resolves.toEqual({ tipo: 'en-otra', dia: '2026-12-10', time: '09:00', reformerNumber: 4 });
    expect(vi.mocked(claseAction).mock.calls).toEqual([['k1']]);
    const g = { dia: '2026-12-10', time: '09:00', reformerNumber: 4 };
    expect(textoQuedoEnOtra(g, '2026-12-09')).toBe('El cambio anterior sí se guardó: quedó el jueves 10 a las 9:00 AM, lugar 4.');
    expect(textoQuedoEnOtra({ ...g, time: '13:00' }, '2026-12-10')).toBe('El cambio anterior sí se guardó: quedó hoy a la 1:00 PM, lugar 4.');
  });
  it('y después de decirlo solo se puede cerrar, con la ✕ de la hoja (D-67): ni «Cerrar» abajo, ni boleto, ni lugares, ni volver a cambiarla', () => {
    const html = renderToStaticMarkup(<PasoYaCambiada quien={ivonne} error="El cambio anterior sí se guardó." />);
    expect(html).toMatch(/Ivonne Cruz[\s\S]*role="alert"[\s\S]*El cambio anterior sí se guardó\./);
    expect(html).not.toContain('<button');
    expect(html).not.toContain('type="radio"');
  });
  it('«Esta reserva ya está cancelada.» se reconoce con el error de verdad (con él se refresca la pantalla de atrás)', async () => {
    const tx = { select: () => ({ from: () => ({ where: () => ({ for: async () => [{ status: 'cancelada' }] }) }) }) } as unknown as Tx;
    const err = await lockOwnBooking(tx, 'b1', 's9').catch((e: Error) => e);
    expect(paraEquipo((err as Error).message)).toBe(YA_CANCELADA);
  });
  it('si se corta al volver a leer, otra vez `sin-red`', async () => {
    vi.mocked(reservarPorAlumnaAction).mockResolvedValueOnce(YA);
    vi.mocked(claseAction).mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(guardarReserva({ ...ids, perdidos: [perdido] })).resolves.toEqual({ tipo: 'sin-red' });
  });
});
