import { describe, expect, it, vi } from 'vitest';

vi.mock('@/app/alumna/_acciones/compra', () => ({ revisarCompraAccion: vi.fn() }));

import { debeSondear, pideRecarga, siguienteEspera, type DatosEspera } from '@/components/alumna/compra/use-revisar-compra';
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
  it('solo confirmando, por pagar, no pasó y no se abrió', () => {
    const si = ESTADOS_COMPRA.filter(debeSondear);
    expect(si.sort()).toEqual(['confirmando', 'no_paso', 'por_pagar_con_lugar', 'por_pagar_sin_lugar', 'sin_abrir']);
  });
  it('el pago de más es final: no se vuelve a preguntar', () => {
    expect(debeSondear('cobrada_de_mas')).toBe(false);
    expect(siguienteEspera(base({ estado: 'cobrada_de_mas' }))).toBeNull();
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
  it('pasada la gracia y vencida la compra, para', () => {
    expect(siguienteEspera(base({ lugarHastaMs: T0 - 200_000, venceMs: T0 - 1 }))).toBeNull();
  });
});

describe('pideRecarga', () => {
  it('los pagados y la anulada piden la página entera; los demás no', () => {
    for (const e of ESTADOS_COMPRA) expect(pideRecarga(e)).toBe(e.startsWith('pagada_') || e === 'anulada');
  });
});
