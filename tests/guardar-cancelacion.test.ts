import { beforeEach, describe, expect, it, vi } from 'vitest';

const acciones = vi.hoisted(() => ({ alumnaDeLaClaseAction: vi.fn(), cancelarPorAlumnaAction: vi.fn(), cancelarTardeYRegresarAction: vi.fn() }));
vi.mock('@/app/panel/clases/actions', () => acciones);

import { alConfirmarCancelacion, guardarCancelacion, type PantallaDeCancelar, type PedidoDeCancelar } from '@/app/panel/clases/guardar-cancelacion';
import type { AlumnaDeLaClase } from '@/lib/equipo/alumna-clase';
import { YA_CANCELADA_TARDE, YA_LLEGO } from '@/lib/equipo/reservas';
import { GENERIC_ERROR } from '@/lib/messages';
import { YA_CANCELADA } from '@/lib/panel/reservar';

const { alumnaDeLaClaseAction: leer, cancelarPorAlumnaAction: cancelar, cancelarTardeYRegresarAction: regresar } = acciones;
const ids = { studentId: 's1', bookingId: 'b1' };
const base: PedidoDeCancelar = { ...ids, classId: 'c1', pila: 'Ana', ilimitado: false, expected: 'a_tiempo', motivo: null };
const tarde: PedidoDeCancelar = { ...base, expected: 'tarde' };
const conMotivo: PedidoDeCancelar = { ...tarde, motivo: 'cortesia' };

const ok = (kind: 'a_tiempo' | 'tarde') => ({ ok: true, data: { kind } });
const no = (message: string, code?: string) => ({ ok: false, message, code });
const YA_TARDE = no('Ya es tarde: si la cancelas, la clase sí se usa de su paquete.', 'ya_es_tarde');
const sinRed = () => Promise.reject(new TypeError('fetch failed'));
const alumna = (kind: AlumnaDeLaClase['puede']['cancelar']) => ({ ok: true, data: { puede: { cancelar: kind, regresar: kind === 'tarde', ficha: true } } as AlumnaDeLaClase });
const SIN_INTERNET = 'No se pudo cancelar. Revisa tu internet y vuelve a intentar.';

beforeEach(() => {
  for (const f of Object.values(acciones)) f.mockReset();
});

/** La pantalla, con la lista de lo que hizo. */
function pantalla(over: Partial<PantallaDeCancelar> = {}) {
  const hizo: string[] = [];
  const v: PantallaDeCancelar = {
    ocupada: { current: false },
    perdida: { current: false },
    aLaVista: () => true,
    conInternet: () => true,
    listo: (t) => void hizo.push(`listo: ${t}`),
    aviso: (t) => void hizo.push(`aviso: ${t}`),
    error: (t) => void hizo.push(`error: ${t}`),
    preguntar: (d) => void hizo.push(`pregunta: ${d.puede.cancelar}`),
    refrescar: () => void hizo.push('refresca'),
    cerrar: () => void hizo.push('cierra'),
    ...over,
  };
  return { v, hizo };
}

describe('guardar la cancelación: qué acción va y con qué', () => {
  it('a tiempo y «Se le descuenta», con lo que se preguntó; sin motivo', async () => {
    cancelar.mockResolvedValueOnce(ok('a_tiempo')).mockResolvedValueOnce(ok('tarde'));
    expect(await guardarCancelacion(base, false)).toEqual({ tipo: 'hecho', como: 'regresada', recuperada: false });
    expect(await guardarCancelacion(tarde, false)).toEqual({ tipo: 'hecho', como: 'descontada', recuperada: false });
    expect(cancelar.mock.calls).toEqual([[{ ...ids, expected: 'a_tiempo' }], [{ ...ids, expected: 'tarde' }]]);
    expect(regresar).not.toHaveBeenCalled();
  });

  it('«Se le regresa», con su motivo y por su acción', async () => {
    regresar.mockResolvedValue(ok('tarde'));
    expect(await guardarCancelacion(conMotivo, false)).toEqual({ tipo: 'hecho', como: 'regresada', recuperada: false });
    expect(regresar.mock.calls).toEqual([[{ ...ids, motivo: 'cortesia' }]]);
    expect(cancelar).not.toHaveBeenCalled();
  });

  it('se preguntó «tarde» y el servidor la canceló a tiempo (el estudio movió la clase): se le regresó', async () => {
    cancelar.mockResolvedValue(ok('a_tiempo'));
    expect(await guardarCancelacion(tarde, false)).toMatchObject({ como: 'regresada' });
    expect(await guardarCancelacion({ ...tarde, ilimitado: true }, false)).toMatchObject({ como: 'sin-cuenta' });
  });
});

describe('al tocar «Sí, cancelar»', () => {
  it('sale bien: «Listo» y se cierra', async () => {
    cancelar.mockResolvedValue(ok('a_tiempo'));
    const { v, hizo } = pantalla();
    await alConfirmarCancelacion(base, v);
    expect(hizo).toEqual(['listo: Listo. Se canceló la reserva de Ana y se le regresó su clase.', 'cierra']);
  });

  it('dos toques: una sola cancelación', async () => {
    let contestar: (r: unknown) => void = () => {};
    cancelar.mockReturnValue(new Promise((r) => (contestar = r)));
    const { v, hizo } = pantalla();
    const uno = alConfirmarCancelacion(base, v);
    const dos = alConfirmarCancelacion(base, v);
    contestar(ok('a_tiempo'));
    await Promise.all([uno, dos]);
    // Mientras la hoja baja, el botón sigue ahí.
    await alConfirmarCancelacion(base, v);
    expect(cancelar).toHaveBeenCalledTimes(1);
    expect(hizo.filter((x) => x === 'cierra')).toHaveLength(1);
  });

  it('se hizo tarde: no se cancela; vuelve a leer, pregunta otra vez y el botón se suelta', async () => {
    cancelar.mockResolvedValue(YA_TARDE);
    leer.mockResolvedValue(alumna('tarde'));
    const { v, hizo } = pantalla();
    await alConfirmarCancelacion(base, v);
    expect(leer.mock.calls).toEqual([[{ classId: 'c1', bookingId: 'b1' }]]);
    expect(hizo).toEqual(['pregunta: tarde']);
    expect(cancelar).toHaveBeenCalledTimes(1);
    expect(v.ocupada.current).toBe(false);
  });

  it('se hizo tarde y cerraron mientras se volvía a leer: el aviso dice que no se canceló', async () => {
    let abierta = true;
    cancelar.mockResolvedValue(YA_TARDE);
    leer.mockImplementation(async () => {
      abierta = false;
      return alumna('tarde');
    });
    const { v, hizo } = pantalla({ aLaVista: () => abierta });
    await alConfirmarCancelacion(base, v);
    expect(hizo).toEqual(['aviso: No se canceló la reserva de Ana. Ya es tarde: si la cancelas, la clase sí se usa de su paquete.']);
  });

  it('se hizo tarde y al volver a leer ya no se puede: dice el motivo del servidor, no lo del internet', async () => {
    cancelar.mockResolvedValueOnce(YA_TARDE).mockResolvedValueOnce(no(YA_LLEGO));
    leer.mockResolvedValue(alumna(null));
    const { v, hizo } = pantalla();
    await alConfirmarCancelacion(base, v);
    expect(hizo).toEqual(['refresca', `error: ${YA_LLEGO}`]);
    // Se vuelve a pedir «a tiempo»: nunca le cuesta la clase sin preguntarlo.
    expect(cancelar.mock.calls).toEqual([[{ ...ids, expected: 'a_tiempo' }], [{ ...ids, expected: 'a_tiempo' }]]);
  });

  it('se hizo tarde y la lectura falla: no se canceló y no cuenta como intento perdido', async () => {
    cancelar.mockResolvedValue(YA_TARDE);
    leer.mockImplementation(sinRed);
    const { v, hizo } = pantalla();
    await alConfirmarCancelacion(base, v);
    expect(hizo).toEqual([`error: ${SIN_INTERNET}`]);
    expect(v.perdida.current).toBe(false);
  });

  it('sin respuesta: el error, sin cerrar; al repetir, «ya está cancelada» es que sí se hizo', async () => {
    cancelar.mockImplementationOnce(sinRed).mockResolvedValueOnce(no(YA_CANCELADA));
    const { v, hizo } = pantalla();
    await alConfirmarCancelacion(tarde, v);
    expect(hizo).toEqual([`error: ${SIN_INTERNET}`]);
    expect(v.perdida.current).toBe(true);
    hizo.length = 0;
    await alConfirmarCancelacion(tarde, v);
    expect(hizo).toEqual(['listo: Listo. La reserva de Ana ya estaba cancelada.', 'refresca', 'cierra']);
    expect(v.perdida.current).toBe(false);
  });

  it('sin respuesta con «Se le regresa»: al repetir, ese texto exacto dice que la clase volvió', async () => {
    regresar.mockImplementationOnce(sinRed).mockResolvedValueOnce(no(YA_CANCELADA));
    const { v, hizo } = pantalla();
    await alConfirmarCancelacion(conMotivo, v);
    await alConfirmarCancelacion(conMotivo, v);
    expect(hizo.slice(1)).toEqual(['listo: Listo. La reserva de Ana ya estaba cancelada y se le regresó su clase.', 'refresca', 'cierra']);
  });

  it('la perdida fue «Se le descuenta» y se repite con «Se le regresa»: no se le regresó, y lo dice', async () => {
    cancelar.mockImplementationOnce(sinRed);
    regresar.mockResolvedValueOnce(no(YA_CANCELADA_TARDE));
    const { v, hizo } = pantalla();
    await alConfirmarCancelacion(tarde, v);
    await alConfirmarCancelacion(conMotivo, v);
    expect(hizo.slice(1)).toEqual(['refresca', `error: ${YA_CANCELADA_TARDE}`]);
  });

  it('sin intento perdido, «ya está cancelada» es un error: la canceló otra persona', async () => {
    cancelar.mockResolvedValue(no(YA_CANCELADA));
    const { v, hizo } = pantalla();
    await alConfirmarCancelacion(base, v);
    expect(hizo).toEqual(['refresca', `error: ${YA_CANCELADA}`]);
  });

  it('el servidor falló: «Vuelve a intentar.», sin hablar del internet', async () => {
    cancelar.mockResolvedValue(no(GENERIC_ERROR));
    const { v, hizo } = pantalla();
    await alConfirmarCancelacion(base, v);
    expect(hizo).toEqual(['error: No se pudo cancelar. Vuelve a intentar.']);
    expect(v.perdida.current).toBe(false);
  });

  it('la cerraron mientras guardaba: el resultado va en un aviso y no se cierra otra vez', async () => {
    const cerrada = { aLaVista: () => false };
    cancelar.mockResolvedValueOnce(ok('tarde')).mockImplementationOnce(sinRed).mockImplementationOnce(sinRed);
    const bien = pantalla(cerrada);
    await alConfirmarCancelacion(tarde, bien.v);
    expect(bien.hizo).toEqual(['listo: Listo. Se canceló la reserva de Ana y la clase se le descontó.']);
    const AVISO = 'aviso: No se pudo cancelar la reserva de Ana. Revisa tu internet y vuelve a intentar.';
    const mal = pantalla(cerrada);
    await alConfirmarCancelacion(tarde, mal.v);
    expect(mal.hizo).toEqual(['refresca', AVISO]);
    // Sin internet no se refresca: Next cambiaría la página por la del navegador.
    const sin = pantalla({ ...cerrada, conInternet: () => false });
    await alConfirmarCancelacion(tarde, sin.v);
    expect(sin.hizo).toEqual([AVISO]);
  });
});
