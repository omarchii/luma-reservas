import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/app/panel/clases/actions', () => ({ cerrarDiaAction: vi.fn(), diaAction: vi.fn(), reabrirAction: vi.fn() }));

import { cerrarDiaAction, diaAction, reabrirAction } from '@/app/panel/clases/actions';
import { alConfirmarCerrar, alConfirmarReabrir, type PantallaDeCerrar } from '@/app/panel/clases/guardar-cerrar';
import { studioInstant } from '@/lib/booking/time';
import type { ClaseEquipo } from '@/lib/equipo/dia';
import { SERVER_ERROR } from '@/lib/messages';

const cerrar = vi.mocked(cerrarDiaAction);
const leer = vi.mocked(diaAction);
const reabrir = vi.mocked(reabrirAction);
const DIA = '2026-12-10';
const clase = (time: string, origen: string | null = null) =>
  ({
    id: time, time, startsAt: studioInstant(DIA, time), durationMinutes: 50, status: origen ? 'cancelada' : 'programada', cancelada: origen ? { origen, por: null } : null, lugares: [], siSeCancela: null,
  }) as unknown as ClaseEquipo;
/** Lo mismo que dice `closeDay`. */
const FRENA = 'Alguna de esas clases ya empezó, ya no está o no es de esa parte del día. Carga otra vez el día.';
const q = { dia: DIA, hoy: '2026-12-09', parte: 'dia' as const, ids: ['08:00', '18:00'] };
const no = (message: string) => ({ ok: false as const, message });
const sinRed = () => Promise.reject(new TypeError('Failed to fetch'));

let abierta = true;
const v = () =>
  ({
    ocupada: { current: false }, perdida: { current: false }, aLaVista: () => abierta, ahora: () => studioInstant('2026-12-09', '12:00'),
    listo: vi.fn(), aviso: vi.fn(), error: vi.fn(), releida: vi.fn(), refrescar: vi.fn(), refrescarConRed: vi.fn(), cerrar: vi.fn(),
  }) satisfies PantallaDeCerrar;

beforeEach(() => {
  vi.resetAllMocks();
  abierta = true;
});

describe('cerrar', () => {
  it('manda las que se enseñaron y dice a cuántas avisó el servidor', async () => {
    cerrar.mockResolvedValue({ ok: true, data: { classes: q.ids, returned: 4, avisadas: 3 } });
    const p = v();
    await alConfirmarCerrar({ ...q, reason: 'Mantenimiento.' }, p);
    expect(cerrar).toHaveBeenCalledWith({ date: DIA, parte: 'dia', classIds: q.ids, todas: true, reason: 'Mantenimiento.' });
    expect(p.listo).toHaveBeenCalledWith('Listo. El jueves 10 quedó cerrado y les avisamos a las 3 alumnas.');
    expect(p.cerrar).toHaveBeenCalledTimes(1);
    // Mientras la hoja baja, otro toque no manda nada.
    await alConfirmarCerrar(q, p);
    expect(cerrar).toHaveBeenCalledTimes(1);
  });

  it('sin respuesta y sí se había cerrado: el siguiente lo reconoce, sin error falso ni decir a cuántas', async () => {
    const p = v();
    cerrar.mockImplementationOnce(sinRed);
    await alConfirmarCerrar(q, p);
    expect(p.error).toHaveBeenCalledWith('No se pudo cerrar. Revisa tu internet y vuelve a intentar.');
    expect([p.perdida.current, p.ocupada.current, p.refrescarConRed.mock.calls.length, p.refrescar.mock.calls.length]).toEqual([true, false, 1, 0]);
    cerrar.mockResolvedValueOnce(no(FRENA));
    leer.mockResolvedValueOnce({ ok: true, data: [clase('08:00', 'dia'), clase('18:00', 'dia')] });
    await alConfirmarCerrar(q, p);
    expect(p.listo).toHaveBeenCalledWith('Listo. El jueves 10 quedó cerrado.');
    expect(p.error).toHaveBeenCalledTimes(1);
    expect(p.refrescar).toHaveBeenCalledTimes(1);
    expect(p.cerrar).toHaveBeenCalledTimes(1);
  });

  it('sin respuesta y no se había cerrado: mientras no se sabe, no dice que nadie recibió aviso; luego enseña lo de ahora', async () => {
    const p = v();
    cerrar.mockImplementationOnce(sinRed);
    await alConfirmarCerrar(q, p);
    cerrar.mockResolvedValueOnce(no(SERVER_ERROR));
    await alConfirmarCerrar(q, p);
    expect(p.error).toHaveBeenLastCalledWith('No se pudo cerrar. Vuelve a intentar.');
    expect(leer).not.toHaveBeenCalled();
    cerrar.mockResolvedValueOnce(no(FRENA));
    const ahora = [clase('08:00'), clase('12:00'), clase('18:00')];
    leer.mockResolvedValueOnce({ ok: true, data: ahora });
    await alConfirmarCerrar(q, p);
    expect(p.releida).toHaveBeenCalledWith(ahora);
    expect(p.error).toHaveBeenLastCalledWith('El día cambió mientras lo veías. Revisa otra vez qué se cancela.');
    expect(p.perdida.current).toBe(false);
    expect(p.listo).not.toHaveBeenCalled();
  });

  it('otra persona lo cerró: no es «Listo»; la hoja enseña lo de ahora', async () => {
    const p = v();
    cerrar.mockResolvedValueOnce(no(FRENA));
    leer.mockResolvedValueOnce({ ok: true, data: [clase('08:00', 'dia'), clase('18:00', 'dia')] });
    await alConfirmarCerrar(q, p);
    expect(p.listo).not.toHaveBeenCalled();
    expect(p.releida).toHaveBeenCalledTimes(1);
    expect(p.refrescar).toHaveBeenCalledTimes(1);
    expect(p.cerrar).not.toHaveBeenCalled();
  });

  it('si el día no cambió (sin permiso) o no se pudo volver a leer, lo que dijo el servidor', async () => {
    const p = v();
    cerrar.mockResolvedValueOnce(no('Tu cuenta no tiene permiso.'));
    leer.mockResolvedValueOnce({ ok: true, data: [clase('08:00'), clase('18:00')] });
    await alConfirmarCerrar(q, p);
    expect(p.error).toHaveBeenLastCalledWith('Tu cuenta no tiene permiso.');
    cerrar.mockResolvedValueOnce(no(FRENA));
    leer.mockImplementationOnce(sinRed);
    await alConfirmarCerrar(q, p);
    expect(p.error).toHaveBeenLastCalledWith(FRENA);
  });

  it('si la cerraron mientras guardaba, el resultado va en un aviso que dice el día', async () => {
    abierta = false;
    const p = v();
    cerrar.mockResolvedValueOnce(no(SERVER_ERROR));
    await alConfirmarCerrar(q, p);
    expect(p.aviso).toHaveBeenCalledWith('No se pudo cerrar el jueves 10 y nadie recibió aviso. Vuelve a intentar.');
    cerrar.mockResolvedValueOnce({ ok: true, data: { classes: q.ids, returned: 0, avisadas: 0 } });
    await alConfirmarCerrar(q, p);
    expect(p.listo).toHaveBeenCalledWith('Listo. El jueves 10 quedó cerrado.');
    expect([p.error.mock.calls.length, p.cerrar.mock.calls.length]).toEqual([0, 0]);
  });
});

describe('volver a abrir', () => {
  const NADA = 'Ese día no tiene clases cerradas que volver a abrir.';
  const abrio = (reabiertas: number, ocupadas = 0, sinCoach = 0) => ({ ok: true as const, data: { reabiertas, ocupadas, sinCoach } });

  it('sale bien, con las que no se abrieron', async () => {
    const p = v();
    reabrir.mockResolvedValueOnce(abrio(3, 1));
    await alConfirmarReabrir(q, p);
    expect(p.listo).toHaveBeenCalledWith('Listo. El jueves 10 vuelve a estar abierto. Una clase no se abrió: a esa hora ya hay otra.');
    expect(p.cerrar).toHaveBeenCalledTimes(1);
  });

  it('no se abrió ninguna: es un error, no un «Listo»', async () => {
    const p = v();
    reabrir.mockResolvedValueOnce(abrio(0, 2));
    await alConfirmarReabrir(q, p);
    expect(p.error).toHaveBeenCalledWith('No se abrió: a esa hora ya hay otra clase.');
    expect(p.listo).not.toHaveBeenCalled();
  });

  it('sin respuesta y sí se había abierto: el siguiente lo reconoce', async () => {
    const p = v();
    reabrir.mockImplementationOnce(sinRed);
    await alConfirmarReabrir(q, p);
    expect(p.error).toHaveBeenCalledWith('No se pudo volver a abrir. Revisa tu internet y vuelve a intentar.');
    reabrir.mockResolvedValueOnce(no(NADA));
    leer.mockResolvedValueOnce({ ok: true, data: [clase('08:00'), clase('18:00')] });
    await alConfirmarReabrir(q, p);
    expect(p.listo).toHaveBeenCalledWith('Listo. El jueves 10 vuelve a estar abierto.');
    expect(p.error).toHaveBeenCalledTimes(1);
  });

  it('otra persona ya lo había abierto: lo que dijo el servidor, y la pantalla de atrás se vuelve a leer', async () => {
    const p = v();
    reabrir.mockResolvedValueOnce(no(NADA));
    await alConfirmarReabrir(q, p);
    expect(leer).not.toHaveBeenCalled();
    expect(p.error).toHaveBeenCalledWith(NADA);
    expect(p.refrescar).toHaveBeenCalledTimes(1);
  });
});
