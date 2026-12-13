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
// El «Listo» con «Deshacer» y los avisos de después (I del dibujo de lo apartado): se mira qué se dice.
vi.mock('@/components/kit/undo-toast', () => ({ showAviso: vi.fn(() => 'aviso-1'), UNDO_MS: 7000 }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { cambiarPorAlumnaAction } from '@/app/panel/clases/actions';
import { toast } from 'sonner';
import { DESHACER_SIN_RED, PasosCambiarla, SIN_ENTRADAS, avisarCambio, deClaseDe, diasParaCambiar, regresarla, textoSuClase } from '@/components/panel/alumnas/pasos-cambiarla';
import { showAviso } from '@/components/kit/undo-toast';
import { PasosReservar } from '@/components/panel/hoja-reservar';
import { studioDate } from '@/lib/booking/time';

const cambiar = vi.mocked(cambiarPorAlumnaAction);
const pasos = vi.mocked(PasosReservar);
const aviso = vi.mocked(showAviso);
const bien = vi.mocked(toast.success);
const mal = vi.mocked(toast.error);
const sofia = { id: 'st-1', name: 'Sofía', lastName: 'Herrera' };
const DE = { classId: 'c-9', localDate: '2026-12-09', time: '09:00', reformerId: 'r-1', reformerNumber: 1 };

beforeEach(() => {
  cambiar.mockReset();
  pasos.mockClear();
  aviso.mockClear();
  bien.mockReset();
  mal.mockReset();
});
/** Espera a que se asiente lo que hizo «Deshacer» (la acción y su `then`). */
const asentar = () => new Promise((r) => setTimeout(r, 0));

describe('los días', () => {
  it('siete desde hoy; si su clase es después, también ese día', () => {
    expect(diasParaCambiar('2026-12-09', '2026-12-10')).toEqual(['2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15']);
    expect(diasParaCambiar('2026-12-09', '2026-12-20').at(-1)).toBe('2026-12-20');
    expect(diasParaCambiar('2026-12-09', '2026-12-20')).toHaveLength(8);
  });
});

describe('su clase de ahora, bajo su nombre (p2-linea.js:340; lo apartado, I, `i-mes`)', () => {
  it('«Hoy a las 9:00 AM · lugar 1»; otro día, corta y con el mes, «Sáb 12 dic, 1:00 PM · lugar 3»; sin lugar, solo la hora', () => {
    expect(textoSuClase(DE, '2026-12-09')).toBe('Hoy a las 9:00 AM · lugar 1');
    expect(textoSuClase({ ...DE, localDate: '2026-12-12', time: '13:00', reformerNumber: 3 }, '2026-12-09')).toBe('Sáb 12 dic, 1:00 PM · lugar 3');
    expect(textoSuClase({ ...DE, reformerNumber: null }, '2026-12-09')).toBe('Hoy a las 9:00 AM');
    expect(textoSuClase({ ...DE, localDate: '2026-12-12', reformerNumber: null }, '2026-12-09')).toBe('Sáb 12 dic, 9:00 AM');
  });
  it('en otro mes, igual de corta: «Sáb 2 ene, 6:00 PM · lugar 1» (decidido por el usuario el 2026-12-12)', () => {
    expect(textoSuClase({ ...DE, localDate: '2027-01-02', time: '18:00' }, '2026-12-28')).toBe('Sáb 2 ene, 6:00 PM · lugar 1');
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
  it('los errores llegan tal cual del servidor (qué se dice lo decide `avisarCambio`)', async () => {
    for (const message of ['Alguien acaba de tomar ese lugar. Elige otro.', 'Esta clase está llena.', 'Faltan menos de 6 horas para su clase, así que ya no se puede cambiar.']) {
      cambiar.mockResolvedValue({ ok: false, message });
      expect(await regresarla({ studentId: 'st-1', bookingId: 'b-2', deClase: DE })()).toMatchObject({ ok: false, message });
    }
  });
  it('si la red falla, la promesa se rechaza', async () => {
    cambiar.mockRejectedValue(new Error('red'));
    await expect(regresarla({ studentId: 'st-1', bookingId: 'b-2', deClase: DE })()).rejects.toThrow('red');
  });
});

describe('los textos de «Deshacer» (I del dibujo de lo apartado, 2026-12-12)', () => {
  const ITZEL = { nombre: 'Itzel', studentId: 'st-1', deClase: { ...DE, time: '18:00' }, hecho: { bookingId: 'b-2', reformerNumber: 4, time: '19:00' } };
  const tocar = (n = 0) => (aviso.mock.calls[n][1] as { onClick: () => void }).onClick();
  it('la cambió: «Listo» con «Deshacer», con la palomita', () => {
    avisarCambio(ITZEL, vi.fn());
    expect(aviso).toHaveBeenCalledWith('Listo. Itzel pasó a las 7:00 PM, lugar 4.', expect.objectContaining({ label: 'Deshacer' }), 'listo');
  });
  it('deshecho: dice a dónde volvió, ya sin «Deshacer»', async () => {
    const deshacer = vi.fn().mockResolvedValue({ ok: true, data: { bookingId: 'b-3', reformerId: 'r-1', reformerNumber: 1, packageId: 'p-1', paquete: 'mismo' } });
    avisarCambio(ITZEL, deshacer);
    tocar();
    await asentar();
    expect(bien).toHaveBeenCalledWith('Listo. Itzel volvió a las 6:00 PM, lugar 1.');
    expect(mal).not.toHaveBeenCalled();
  });
  it('ya tomaron su lugar (o se llenó su clase): lo dice y dónde se queda, sin «Deshacer»', async () => {
    for (const message of ['Alguien acaba de tomar ese lugar. Elige otro.', 'Esta clase está llena.']) {
      mal.mockReset();
      avisarCambio(ITZEL, vi.fn().mockResolvedValue({ ok: false, message }));
      tocar(aviso.mock.calls.length - 1);
      await asentar();
      expect(mal).toHaveBeenCalledWith('Ya tomaron su lugar de las 6:00 PM. Itzel se queda a las 7:00 PM.');
    }
  });
  it('otro error del servidor: su texto, sin «Deshacer»', async () => {
    const message = 'Faltan menos de 6 horas para su clase, así que ya no se puede cambiar.';
    avisarCambio(ITZEL, vi.fn().mockResolvedValue({ ok: false, message }));
    tocar();
    await asentar();
    expect(mal).toHaveBeenCalledWith(message);
  });
  it('sin internet: el error de siempre y «Deshacer» sigue ahí; vuelve a intentar una sola vez por aviso', async () => {
    const deshacer = vi.fn().mockRejectedValueOnce(new Error('red')).mockResolvedValue({ ok: true, data: { bookingId: 'b-3', reformerId: 'r-1', reformerNumber: 1, packageId: 'p-1', paquete: 'mismo' } });
    avisarCambio(ITZEL, deshacer);
    tocar();
    await asentar();
    expect(mal).toHaveBeenCalledWith(DESHACER_SIN_RED, expect.objectContaining({ duration: 7000, action: expect.objectContaining({ label: 'Deshacer' }) }));
    expect(DESHACER_SIN_RED).toBe('No se pudo deshacer. Revisa tu internet y vuelve a intentar.');
    const otra = (mal.mock.calls[0][1] as unknown as { action: { onClick: () => void } }).action.onClick;
    otra();
    otra();
    await asentar();
    expect(deshacer).toHaveBeenCalledTimes(2);
    expect(bien).toHaveBeenCalledWith('Listo. Itzel volvió a las 6:00 PM, lugar 1.');
  });
  /** Su clase de antes vuelta a leer: con ella en el lugar `n` (o sin ella). */
  const suClase = (n: number | null) => ({
    ok: true as const,
    data: { id: 'c-9', lugares: [{ reformer: { id: 'r-1', number: 1, label: '1' }, reserva: n === 1 ? { id: 'b-3', alumna: { id: 'st-1' } } : null, apartado: false }, { reformer: { id: 'r-5', number: 5, label: '5' }, reserva: n === 5 ? { id: 'b-3', alumna: { id: 'st-1' } } : null, apartado: false }] },
  });
  const sinRedYReintento = async (respuesta: { ok: false; message: string }, leer: ReturnType<typeof vi.fn>) => {
    const deshacer = vi.fn().mockRejectedValueOnce(new Error('red')).mockResolvedValue(respuesta);
    avisarCambio(ITZEL, deshacer, leer as never);
    tocar(aviso.mock.calls.length - 1);
    await asentar();
    (mal.mock.calls[0][1] as unknown as { action: { onClick: () => void } }).action.onClick();
    await asentar();
    await asentar();
    return deshacer;
  };
  it('sin respuesta pero sí se deshizo: el reintento («Esta reserva ya está cancelada.») dice lo mismo que un deshacer que salió bien', async () => {
    const leer = vi.fn().mockResolvedValue(suClase(5));
    await sinRedYReintento({ ok: false, message: 'Esta reserva ya está cancelada.' }, leer);
    expect(leer).toHaveBeenCalledWith('c-9');
    // El lugar es el que tiene de verdad en su clase de antes.
    expect(bien).toHaveBeenCalledWith('Listo. Itzel volvió a las 6:00 PM, lugar 5.');
    expect(mal).toHaveBeenCalledTimes(1); // solo el «No se pudo deshacer» de la primera vez
  });
  it('también si el servidor contesta «Ya tiene lugar en esta clase.»', async () => {
    await sinRedYReintento({ ok: false, message: 'Ya tiene lugar en esta clase.' }, vi.fn().mockResolvedValue(suClase(1)));
    expect(bien).toHaveBeenCalledWith('Listo. Itzel volvió a las 6:00 PM, lugar 1.');
  });
  it('si en su clase de antes no está (la canceló otra persona) o no se pudo leer, el error del servidor, como antes', async () => {
    await sinRedYReintento({ ok: false, message: 'Esta reserva ya está cancelada.' }, vi.fn().mockResolvedValue(suClase(null)));
    expect(bien).not.toHaveBeenCalled();
    expect(mal).toHaveBeenLastCalledWith('Esta reserva ya está cancelada.');
    mal.mockReset();
    await sinRedYReintento({ ok: false, message: 'Esta reserva ya está cancelada.' }, vi.fn().mockRejectedValue(new Error('red')));
    expect(bien).not.toHaveBeenCalled();
    expect(mal).toHaveBeenLastCalledWith('Esta reserva ya está cancelada.');
  });
  it('en el primer intento ese error no se toma por deshecho (no hubo uno antes que pudiera haberlo hecho)', async () => {
    const leer = vi.fn();
    avisarCambio(ITZEL, vi.fn().mockResolvedValue({ ok: false, message: 'Esta reserva ya está cancelada.' }), leer as never);
    tocar();
    await asentar();
    expect(leer).not.toHaveBeenCalled();
    expect(mal).toHaveBeenCalledWith('Esta reserva ya está cancelada.');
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
    expect(aviso).toHaveBeenCalledWith('Listo. Sofía pasó a las 10:00 AM, lugar 4.', expect.objectContaining({ label: 'Deshacer' }), 'listo');
    cambiar.mockResolvedValue({ ok: true, data: { bookingId: 'b-3', reformerId: 'r-1', reformerNumber: 1, packageId: 'p-1', paquete: 'mismo' } });
    (aviso.mock.calls[0][1] as { onClick: () => void }).onClick();
    await asentar();
    expect(cambiar).toHaveBeenCalledWith({ studentId: 'st-1', bookingId: 'b-2', toClassId: 'c-9', reformerId: 'r-1' });
    expect(bien).toHaveBeenCalledWith('Listo. Sofía volvió a las 9:00 AM, lugar 1.');
  });
});
