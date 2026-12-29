import { describe, expect, it, vi } from 'vitest';

vi.mock('@/app/alumna/_acciones/compra', () => ({ revisarCompraAccion: vi.fn() }));

import {
  ESPERA_TRAS_FALLA_MS,
  conPiezaDeCarga,
  debeSondear,
  esperaTrasFalla,
  pideRecarga,
  siguienteEspera,
  unaALaVez,
  type DatosEspera,
} from '@/components/alumna/compra/use-revisar-compra';
import type { CompraParaAlumna } from '@/lib/compra/leer';
import { ESTADOS_COMPRA } from '@/lib/compra/estado';

/*
 * El sondeo de Pago (T3 paso 2 y R4 del plan de las pantallas de la compra): cuándo vuelve a preguntar y cuándo para.
 * Solo pregunta: lo que pinta lo dice el servidor.
 */

const T0 = Date.parse('2026-12-09T15:00:00.000Z');
const base = (x: Partial<DatosEspera>): DatosEspera => ({
  estado: 'por_pagar_con_lugar',
  confirmandoDesdeMs: null,
  piezaAbierta: false,
  ahoraMs: T0,
  lugarHastaMs: null,
  venceMs: T0 + 50 * 60_000,
  ...x,
});

describe('debeSondear', () => {
  it('solo confirmando, por pagar, no pasó, no se abrió y su correo', () => {
    const si = ESTADOS_COMPRA.filter(debeSondear);
    expect(si.sort()).toEqual(['confirmando', 'correo_no_aceptado', 'no_paso', 'por_pagar_con_lugar', 'por_pagar_sin_lugar', 'sin_abrir']);
  });
  it('el pago de más es final: no se vuelve a preguntar', () => {
    expect(debeSondear('cobrada_de_mas')).toBe(false);
    expect(siguienteEspera(base({ estado: 'cobrada_de_mas' }))).toBeNull();
  });
  it('el correo que la pasarela no acepta: cada 15 s, por si el estudio ya lo corrigió, hasta que la compra vence', () => {
    expect(siguienteEspera(base({ estado: 'correo_no_aceptado' }))).toBe(15_000);
    expect(siguienteEspera(base({ estado: 'sin_abrir' }))).not.toBe(15_000);
  });
  it('muchos intentos y cerrada no se preguntan solos', () => {
    expect(siguienteEspera(base({ estado: 'muchos_intentos' }))).toBeNull();
    expect(siguienteEspera(base({ estado: 'cerrada' }))).toBeNull();
  });
});

describe('siguienteEspera: confirmando', () => {
  const conf = (t: number) => siguienteEspera(base({ estado: 'confirmando', confirmandoDesdeMs: T0, ahoraMs: T0 + t }));
  it('cada 2 s los primeros 20 s', () => {
    expect(conf(0)).toBe(2_000);
    expect(conf(19_000)).toBe(2_000);
  });
  it('luego cada 5 s', () => {
    expect(conf(20_000)).toBe(5_000);
    expect(conf(100_000)).toBe(5_000);
  });
  it('no pasa de los 2 minutos y ahí para («Revisar otra vez»)', () => {
    expect(conf(118_000)).toBe(2_000);
    expect(conf(120_000)).toBeNull();
    expect(conf(300_000)).toBeNull();
  });
});

describe('siguienteEspera: por pagar', () => {
  it('con la pieza abierta, cada 15 s', () => {
    expect(siguienteEspera(base({ piezaAbierta: true }))).toBe(15_000);
  });
  it('sin pieza ni lugar, solo al vencer la compra', () => {
    expect(siguienteEspera(base({ venceMs: T0 + 60_000 }))).toBe(60_500);
  });
  it('al llegar el lugar a cero, aunque falte para la pieza', () => {
    expect(siguienteEspera(base({ piezaAbierta: true, lugarHastaMs: T0 + 3_000 }))).toBe(3_500);
  });
  it('en la gracia del lugar (2 min), cada 10 s; al final, lo que falte', () => {
    expect(siguienteEspera(base({ estado: 'no_paso', lugarHastaMs: T0 - 1_000 }))).toBe(10_000);
    expect(siguienteEspera(base({ estado: 'sin_abrir', lugarHastaMs: T0 - 115_000 }))).toBe(5_500);
  });
  it('vencida la compra, cada 10 s durante 3.5 min: el reloj del servidor la cierra en su vuelta de cada minuto, o tras sus 2 min de gracia (R4)', () => {
    for (const estado of ['por_pagar_sin_lugar', 'no_paso', 'sin_abrir'] as const) expect(siguienteEspera(base({ estado, venceMs: T0 - 500 })), estado).toBe(10_000);
    expect(siguienteEspera(base({ venceMs: T0 - 180_000 }))).toBe(10_000);
    expect(siguienteEspera(base({ venceMs: T0 - 205_000 }))).toBe(5_500);
  });
  it('pasada la gracia del lugar y la de la compra, para', () => {
    expect(siguienteEspera(base({ lugarHastaMs: T0 - 200_000, venceMs: T0 - 210_000 }))).toBeNull();
  });
});

describe('pideRecarga', () => {
  it('los pagados y la anulada piden la página entera; los demás no', () => {
    for (const e of ESTADOS_COMPRA) expect(pideRecarga(e)).toBe(e.startsWith('pagada_') || e === 'anulada');
  });
});

const compraDe = (estado: CompraParaAlumna['vista']['estado'], pantalla: CompraParaAlumna['pantalla'], pagoId = 'p1') =>
  ({ saleId: 's', vista: { estado }, pantalla, pagoId }) as unknown as CompraParaAlumna;

describe('conPiezaDeCarga (B1): la respuesta del sondeo no trae la pieza', () => {
  const carga = compraDe('por_pagar_con_lugar', { tipo: 'embebido', datos: { ref: 'sim_1' } });
  it('mismo estado que la carga y `pantalla: null`: la pieza sigue', () => {
    const r = conPiezaDeCarga(carga, compraDe('por_pagar_con_lugar', null), false);
    expect(r.compra.pantalla).toEqual(carga.pantalla);
    expect(r.cambio).toBe(false);
  });
  it('si el estado cambia, null (y queda «Intentar otra vez», como hoy)', () => {
    const r = conPiezaDeCarga(carga, compraDe('no_paso', null), false);
    expect(r.compra.pantalla).toBeNull();
    expect(r.cambio).toBe(true);
  });
  it('entre los dos «por pagar», con el mismo pago, sigue (caso 16: lo escrito no se pierde al acabarse el tiempo)', () => {
    expect(conPiezaDeCarga(carga, compraDe('por_pagar_sin_lugar', null), false)).toMatchObject({ compra: { pantalla: carga.pantalla }, cambio: false });
  });
  it('con otro pago, o sin pago que espere, no', () => {
    for (const estado of ['por_pagar_con_lugar', 'por_pagar_sin_lugar'] as const) {
      expect(conPiezaDeCarga(carga, compraDe(estado, null, 'p2'), false)).toMatchObject({ compra: { pantalla: null }, cambio: true });
    }
    expect(conPiezaDeCarga(carga, { ...compraDe('por_pagar_con_lugar', null), pagoId: null }, false).compra.pantalla).toBeNull();
  });
  it('a cualquier otro estado, se suelta', () => {
    for (const estado of ESTADOS_COMPRA.filter((e) => !e.startsWith('por_pagar_'))) expect(conPiezaDeCarga(carga, compraDe(estado, null), false).compra.pantalla, estado).toBeNull();
  });
  it('una vez que cambió, aunque regrese al estado de la carga, ya no la vuelve a poner', () => {
    expect(conPiezaDeCarga(carga, compraDe('por_pagar_con_lugar', null), true).compra.pantalla).toBeNull();
  });
});

describe('unaALaVez (I2): una sola consulta en vuelo', () => {
  it('quien pide durante una espera a la que sigue, que corre una sola vez', async () => {
    const fin: Array<() => void> = [];
    const correr = vi.fn(() => new Promise<void>((r) => fin.push(r)));
    const pedir = unaALaVez(correr);
    const listo: string[] = [];
    void pedir().then(() => listo.push('primera'));
    const b = pedir().then(() => listo.push('b'));
    const c = pedir().then(() => listo.push('c'));
    expect(correr).toHaveBeenCalledTimes(1);
    fin[0]();
    await new Promise((r) => setTimeout(r, 0));
    expect(listo).toEqual(['primera']);
    expect(correr).toHaveBeenCalledTimes(2);
    fin[1]();
    await Promise.all([b, c]);
    expect(listo).toEqual(['primera', 'b', 'c']);
    expect(correr).toHaveBeenCalledTimes(2);
  });
  it('si una consulta falla, la siguiente corre igual', async () => {
    let n = 0;
    const pedir = unaALaVez(async () => {
      if (++n === 1) throw new Error('x');
    });
    const a = pedir().catch(() => 'fallo');
    await pedir();
    expect(await a).toBe('fallo');
    expect(n).toBe(2);
  });
});

describe('esperaTrasFalla (M1)', () => {
  it('tras una falla, entre 5 y 15 s; sin falla, la de siempre; sin espera, nada', () => {
    expect(esperaTrasFalla(45 * 60_000, true)).toBe(15_000);
    expect(esperaTrasFalla(2_000, true)).toBe(ESPERA_TRAS_FALLA_MS);
    expect(ESPERA_TRAS_FALLA_MS).toBe(5_000);
    expect(esperaTrasFalla(15_000, true)).toBe(15_000);
    expect(esperaTrasFalla(2_000, false)).toBe(2_000);
    expect(esperaTrasFalla(null, true)).toBeNull();
  });
});
