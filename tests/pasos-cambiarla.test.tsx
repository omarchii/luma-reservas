import { ArrowRightLeft } from 'lucide-react';
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClaseEquipo } from '@/lib/equipo/dia';
import type { PermissionKey } from '@/lib/permissions/catalog';

// La fábrica de A8 (`tests/hoja-reservar.test.tsx`), sin `importOriginal`: el módulo de verdad trae `@/lib/equipo/sesion`,
// que trae `@/lib/session`, y `import 'server-only'` no carga en Vitest.
vi.mock('@/app/panel/clases/actions', () => ({ buscarAlumnasAction: vi.fn(), diaAction: vi.fn(), claseAction: vi.fn(), reservarPorAlumnaAction: vi.fn(), cambiarPorAlumnaAction: vi.fn() }));
// Los pasos de A8 no se pintan aquí: se mira qué les pasa `PasosCambiarla`.
vi.mock('@/components/panel/hoja-reservar', () => ({ PasosReservar: vi.fn(() => null) }));
vi.mock('@/components/panel/listo', () => ({ avisarListo: vi.fn() }));

import { cambiarPorAlumnaAction } from '@/app/panel/clases/actions';
import { PasosCambiarla, SIN_ENTRADAS, deClaseDe, diasParaCambiar, regresarla, textoSuClase } from '@/components/panel/alumnas/pasos-cambiarla';
import { PasosReservar } from '@/components/panel/hoja-reservar';
import { avisarListo } from '@/components/panel/listo';
import { studioDate } from '@/lib/booking/time';

const cambiar = vi.mocked(cambiarPorAlumnaAction);
const pasos = vi.mocked(PasosReservar);
const listo = vi.mocked(avisarListo);
const sofia = { id: 'st-1', name: 'Sofía', lastName: 'Herrera' };
const DE = { classId: 'c-9', localDate: '2026-12-09', time: '09:00', reformerId: 'r-1', reformerNumber: 1 };

beforeEach(() => {
  cambiar.mockReset();
  pasos.mockClear();
  listo.mockReset();
});

describe('los días', () => {
  it('siete desde hoy; si su clase es después, también ese día', () => {
    expect(diasParaCambiar('2026-12-09', '2026-12-10')).toEqual(['2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15']);
    expect(diasParaCambiar('2026-12-09', '2026-12-20').at(-1)).toBe('2026-12-20');
    expect(diasParaCambiar('2026-12-09', '2026-12-20')).toHaveLength(8);
  });
});

describe('su clase de ahora, bajo su nombre (p2-linea.js:340)', () => {
  it('«Hoy a las 9:00 AM · lugar 1»; otro día, con su nombre; sin lugar, solo la hora', () => {
    expect(textoSuClase(DE, '2026-12-09')).toBe('Hoy a las 9:00 AM · lugar 1');
    expect(textoSuClase({ ...DE, localDate: '2026-12-12', time: '13:00', reformerNumber: 3 }, '2026-12-09')).toBe('Sábado 12 a la 1:00 PM · lugar 3');
    expect(textoSuClase({ ...DE, reformerNumber: null }, '2026-12-09')).toBe('Hoy a las 9:00 AM');
  });
});

describe('regresarla («Deshacer»)', () => {
  it('cambia la reserva NUEVA de vuelta a su clase y su lugar de antes', async () => {
    cambiar.mockResolvedValue({ ok: true, data: { bookingId: 'b-3', reformerId: 'r-1', reformerNumber: 1, packageId: 'p-1', paquete: 'mismo' } });
    const r = await regresarla({ studentId: 'st-1', bookingId: 'b-2', deClase: DE })();
    expect(cambiar).toHaveBeenCalledWith({ studentId: 'st-1', bookingId: 'b-2', toClassId: 'c-9', reformerId: 'r-1' });
    expect(r.ok).toBe(true);
  });
  it('sin lugar de antes, que el servidor elija', async () => {
    cambiar.mockResolvedValue({ ok: true, data: { bookingId: 'b-3', reformerId: 'r-2', reformerNumber: 2, packageId: 'p-1', paquete: 'mismo' } });
    await regresarla({ studentId: 'st-1', bookingId: 'b-2', deClase: { ...DE, reformerId: null } })();
    expect(cambiar).toHaveBeenCalledWith({ studentId: 'st-1', bookingId: 'b-2', toClassId: 'c-9', reformerId: undefined });
  });
  it('los errores, con el texto del servidor (los propios de «Deshacer» esperan su dibujo)', async () => {
    for (const message of ['Alguien acaba de tomar ese lugar. Elige otro.', 'Esta clase está llena.', 'Faltan menos de 6 horas para su clase, así que ya no se puede cambiar.']) {
      cambiar.mockResolvedValue({ ok: false, message });
      expect(await regresarla({ studentId: 'st-1', bookingId: 'b-2', deClase: DE })()).toMatchObject({ ok: false, message });
    }
  });
  it('si la red falla, el aviso de A1 enseña el error genérico (la promesa se rechaza)', async () => {
    cambiar.mockRejectedValue(new Error('red'));
    await expect(regresarla({ studentId: 'st-1', bookingId: 'b-2', deClase: DE })()).rejects.toThrow('red');
  });
});

describe('Cambiarla, desde la hoja de la alumna en Clases', () => {
  it('su lugar sale de la figura de la clase', () => {
    const clase = {
      id: 'c-9',
      localDate: '2026-12-09',
      time: '09:00',
      lugares: [
        { reformer: { id: 'r-1', number: 1, label: '1' }, reserva: { id: 'b-1' }, apartado: false },
        { reformer: { id: 'r-2', number: 2, label: '2' }, reserva: null, apartado: false },
      ],
    } as unknown as ClaseEquipo;
    expect(deClaseDe(clase, 'b-1')).toEqual({ classId: 'c-9', localDate: '2026-12-09', time: '09:00', reformerId: 'r-1', reformerNumber: 1 });
    expect(deClaseDe(clase, 'b-x')).toMatchObject({ reformerId: null, reformerNumber: null });
  });
});

describe('PasosCambiarla', () => {
  const permisos = new Set<PermissionKey>(['reservas.alumnas', 'paquetes.vender', 'alumnas.alta']);
  it('le pasa a reservar su día, los días, a ella, «No, dejarla donde está» y ninguna entrada de vender ni de alumna nueva', () => {
    const volver = () => {};
    renderToStaticMarkup(<PasosCambiarla alumna={sofia} bookingId="b-1" deClase={DE} permisos={permisos} volver={volver} cerrar={() => {}} />);
    const p = pasos.mock.calls[0][0];
    // Aunque traiga `paquetes.vender` y `alumnas.alta`: con `SIN_ENTRADAS`, A8 no pinta esas ramas.
    expect(p).toMatchObject({ dia: '2026-12-09', alumna: sofia, permisos, entradas: SIN_ENTRADAS, cambiar: { bookingId: 'b-1', studentId: 'st-1', alDejarla: volver } });
    expect(p.dias).toEqual(diasParaCambiar(studioDate(new Date()), DE.localDate));
    expect(SIN_ENTRADAS).toEqual({ suFicha: null, Cambiarla: null, VenderYReservar: null, AlumnaNueva: null, LlegoSinReserva: null });
  });
  it('desde la ficha, los días salen de su `hoy`, no del reloj', () => {
    renderToStaticMarkup(<PasosCambiarla alumna={sofia} bookingId="b-1" deClase={DE} permisos={permisos} hoy="2026-12-08" cerrar={() => {}} />);
    expect(pasos.mock.calls[0][0].dias).toEqual(diasParaCambiar('2026-12-08', DE.localDate));
  });
  it('el ícono de cambiar (las dos flechas) y su clase de ahora, con el `hoy` de la ficha', () => {
    renderToStaticMarkup(<PasosCambiarla alumna={sofia} bookingId="b-1" deClase={DE} permisos={permisos} hoy="2026-12-09" cerrar={() => {}} />);
    const c = pasos.mock.calls[0][0].cambiar!;
    expect((c.icono as ReactElement).type).toBe(ArrowRightLeft);
    expect(c.suClase).toBe('Hoy a las 9:00 AM · lugar 1');
  });
  it('al cambiarla avisa con el texto de A8 y «Deshacer», que la regresa a su clase y su lugar de antes', async () => {
    renderToStaticMarkup(<PasosCambiarla alumna={sofia} bookingId="b-1" deClase={DE} permisos={permisos} cerrar={() => {}} />);
    pasos.mock.calls[0][0].cambiar!.alCambiar!({ bookingId: 'b-2', reformerNumber: 4, time: '10:00' });
    // Sin tercer argumento: al deshacer dice el de siempre de `showUndo` (el texto propio espera su dibujo).
    expect(listo).toHaveBeenCalledWith('Listo. Sofía pasó a las 10:00 AM, lugar 4.', expect.any(Function));
    const [, deshacer, hecho] = listo.mock.calls[0];
    expect(hecho).toBeUndefined();
    cambiar.mockResolvedValue({ ok: true, data: { bookingId: 'b-3', reformerId: 'r-1', reformerNumber: 1, packageId: 'p-1', paquete: 'mismo' } });
    await deshacer!();
    expect(cambiar).toHaveBeenCalledWith({ studentId: 'st-1', bookingId: 'b-2', toClassId: 'c-9', reformerId: 'r-1' });
  });
});
