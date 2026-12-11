import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { dejarDeReleer, hayConexion, loDeAtras, releerAlIrse, releerConRed } from '@/lib/panel/releer-con-red';

describe('volver a leer solo si el servidor contesta (con la lectura caída, Next cambiaría la página por la del navegador)', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const armar = (...contesta: boolean[]) => {
    const win = new EventTarget();
    const hay = vi.fn(async () => contesta.shift() ?? false);
    const leer = vi.fn();
    const soltar = releerConRed({ hay, leer, win });
    return { win, hay, leer, soltar };
  };

  it('si contesta, lee una vez', async () => {
    const { leer, hay } = armar(true);
    await vi.advanceTimersByTimeAsync(180_000);
    expect(leer).toHaveBeenCalledTimes(1);
    expect(hay).toHaveBeenCalledTimes(1);
  });
  it('si no, vuelve a probar al minuto, y ya que contesta lee una vez', async () => {
    const { leer, hay } = armar(false, false, true);
    await vi.advanceTimersByTimeAsync(59_000);
    expect(hay).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(240_000);
    expect(hay).toHaveBeenCalledTimes(3);
    expect(leer).toHaveBeenCalledTimes(1);
  });
  it('al volver la red prueba ya; si aún no está lista, no lee', async () => {
    const { win, leer, hay } = armar(false, false, true);
    await vi.advanceTimersByTimeAsync(1_000);
    win.dispatchEvent(new Event('online'));
    await vi.advanceTimersByTimeAsync(1_000);
    expect(hay).toHaveBeenCalledTimes(2);
    expect(leer).not.toHaveBeenCalled();
    win.dispatchEvent(new Event('online'));
    await vi.advanceTimersByTimeAsync(240_000);
    expect(hay).toHaveBeenCalledTimes(3);
    expect(leer).toHaveBeenCalledTimes(1);
  });
  it('si la pantalla se fue, ni lee ni vuelve a probar', async () => {
    const enVuelo = armar(true);
    enVuelo.soltar();
    const esperando = armar(false, true);
    await vi.advanceTimersByTimeAsync(1_000);
    esperando.soltar();
    esperando.win.dispatchEvent(new Event('online'));
    await vi.advanceTimersByTimeAsync(180_000);
    expect(enVuelo.leer).not.toHaveBeenCalled();
    expect(esperando.leer).not.toHaveBeenCalled();
    expect(esperando.hay).toHaveBeenCalledTimes(1);
  });
  it('de una hoja que se va: sigue esperando la red, una sola a la vez; en otra pantalla ya no lee, y se puede soltar', async () => {
    const win = Object.assign(new EventTarget(), { location: { pathname: '/panel/clases' } });
    let red = false;
    const hay = async () => red;
    const [una, otra, lejos, suelta] = [vi.fn(), vi.fn(), vi.fn(), vi.fn()];
    releerAlIrse(una, { win, hay });
    releerAlIrse(otra, { win, hay });
    await vi.advanceTimersByTimeAsync(1_000);
    expect(otra).not.toHaveBeenCalled();
    red = true;
    await vi.advanceTimersByTimeAsync(180_000);
    expect(una).not.toHaveBeenCalled();
    expect(otra).toHaveBeenCalledTimes(1);

    red = false;
    releerAlIrse(lejos, { win, hay });
    await vi.advanceTimersByTimeAsync(1_000);
    win.location.pathname = '/panel';
    red = true;
    await vi.advanceTimersByTimeAsync(180_000);
    expect(lejos).not.toHaveBeenCalled();

    releerAlIrse(suelta, { win, hay });
    dejarDeReleer();
    await vi.advanceTimersByTimeAsync(180_000);
    expect(suelta).not.toHaveBeenCalled();
  });
  it('lo de atrás de una hoja: espera a que la hoja se vaya, lee una vez, y si ya se había ido, en ese momento', () => {
    const leer = vi.fn();
    const atras = loDeAtras(leer, (f) => f());
    atras.seFue(); // nada cambió
    atras.seAbrio();
    atras.quedoViejo();
    atras.quedoViejo();
    expect(leer).not.toHaveBeenCalled();
    atras.seFue();
    atras.seFue();
    expect(leer).toHaveBeenCalledTimes(1);
    atras.quedoViejo(); // la cerraron mientras guardaba y la respuesta se perdió
    expect(leer).toHaveBeenCalledTimes(2);
    atras.seAbrio();
    atras.quedoViejo();
    atras.alDia(); // al repetir sí salió: lo guardado ya trajo la pantalla
    atras.seFue();
    expect(leer).toHaveBeenCalledTimes(2);
  });
  it('hay conexión solo si el servidor dice que está bien: ni sin red ni con un error', async () => {
    const pedir = vi.fn<typeof fetch>();
    vi.stubGlobal('fetch', pedir);
    pedir.mockResolvedValueOnce(new Response('{}'));
    expect(await hayConexion()).toBe(true);
    expect(pedir.mock.calls[0][0]).toBe('/api/salud');
    pedir.mockResolvedValueOnce(new Response('{}', { status: 503 }));
    expect(await hayConexion()).toBe(false);
    pedir.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    expect(await hayConexion()).toBe(false);
  });
});
