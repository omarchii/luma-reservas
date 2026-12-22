import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('react', async (o) => ({ ...(await o<typeof import('react')>()), ...(await import('./helpers/ganchos')).ganchos }));
const m = vi.hoisted(() => ({ empezar: vi.fn(), visto: vi.fn(), refresh: vi.fn(), push: vi.fn(), replace: vi.fn(), irACompra: vi.fn() }));
vi.mock('next/navigation', () => {
  const router = { refresh: m.refresh, push: m.push, replace: m.replace };
  return { useRouter: () => router, usePathname: () => '/', useSearchParams: () => new URLSearchParams() };
});
vi.mock('@/app/alumna/_acciones/compra', () => ({ empezarCompraAccion: m.empezar }));
vi.mock('@/app/alumna/_acciones/horario', () => ({ markNoClassesNoticeAction: m.visto }));
vi.mock('@/components/alumna/compra/ir-a-compra', async (o) => ({ ...(await o<object>()), irACompra: m.irACompra }));

import { SinClasesCompra, type SinClasesHoja } from '@/components/alumna/compra/sin-clases-compra';
import type { VistaSinClases } from '@/lib/alumna/sin-clases';
import type { OpcionCompra } from '@/lib/compra/opciones';
import { montar, type Elemento } from './helpers/ganchos';

/* «Comprar otro igual» (N3 de la compra, T8), montado con la acción simulada: qué hace con lo que contesta el servidor. */

const OCHO: OpcionCompra = { typeId: 't8', name: '8 clases', classes: 8, validityDays: 30, priceCents: 145000, sirveParaClase: true, empiezaEnFila: false };
const VISTA: VistaSinClases = { clases: 8, vencioEl: null, palomitas: null, igual: OCHO };
const CLASE = { id: 'c1', startsAt: '2026-11-30T15:00:00.000Z', reformerId: 'r3' };
const contesta = (data: unknown) => m.empezar.mockResolvedValue({ ok: true, data });

beforeEach(() => {
  vi.useFakeTimers({ now: Date.parse('2026-11-30T14:00:00.000Z') });
  vi.resetAllMocks();
  m.visto.mockResolvedValue({ ok: true, data: undefined });
  const oye = { addEventListener: vi.fn(), removeEventListener: vi.fn() };
  vi.stubGlobal('window', { ...oye, location: { reload: vi.fn() }, matchMedia: () => ({ matches: false, ...oye }) });
  vi.stubGlobal('document', { ...oye, title: '' });
  vi.stubGlobal('navigator', { onLine: true });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
const pasa = () => vi.advanceTimersByTimeAsync(0);

type Hoja = Parameters<typeof SinClasesHoja>[0];
const abre = () => {
  const c = montar(() => SinClasesCompra({ v: VISTA, clase: CLASE, dia: '2026-11-30', escribirUrl: null }));
  const hoja = () => (c.arbol as Elemento).props as unknown as Hoja;
  return { hoja, toca: async () => (hoja().onIgual(), await pasa()) };
};

describe('Cambió el paquete mientras lo veía (`paquete_cambio`)', () => {
  it('solo el precio: el botón enseña el nuevo, sin releer la página ni ir a Pago, y el segundo toque lo manda como lo que vio', async () => {
    contesta({ ok: false, motivo: 'paquete_cambio', nuevo: { ...OCHO, priceCents: 155000 } });
    const p = abre();
    await p.toca();
    expect(p.hoja().v.igual?.priceCents).toBe(155000);
    expect(p.hoja().ocupado).toBe(false);
    expect(m.refresh).not.toHaveBeenCalled();
    expect(m.replace).not.toHaveBeenCalled();
    expect(m.irACompra).not.toHaveBeenCalled();
    contesta({ ok: true, saleId: 'v1', abierta: true });
    await p.toca();
    expect(m.empezar.mock.calls.map(([x]) => x.vio)).toEqual([
      { priceCents: 145000, classes: 8, validityDays: 30, startsAt: CLASE.startsAt },
      { priceCents: 155000, classes: 8, validityDays: 30, startsAt: CLASE.startsAt },
    ]);
    expect(m.irACompra).toHaveBeenCalledExactlyOnceWith('v1');
  });
  it.each([
    ['las clases', { classes: 10 }],
    ['las clases y el precio', { classes: 10, priceCents: 155000 }],
    ['la vigencia', { validityDays: 20 }],
    ['y ya no le sirve para esa clase', { priceCents: 155000, sirveParaClase: false }],
  ])('%s: ya no es otro igual; a Elige tu paquete con esa clase y ese marcado, y el botón no se suelta', async (_n, otro) => {
    contesta({ ok: false, motivo: 'paquete_cambio', nuevo: { ...OCHO, ...otro } });
    const p = abre();
    await p.toca();
    expect(m.replace).toHaveBeenCalledExactlyOnceWith('/comprar?clase=c1&paquete=t8');
    expect(p.hoja().v.igual).toEqual(OCHO);
    expect(p.hoja().ocupado).toBe(true);
    await p.toca();
    expect(m.empezar).toHaveBeenCalledTimes(1);
    expect(m.refresh).not.toHaveBeenCalled();
    expect(m.irACompra).not.toHaveBeenCalled();
  });
});

it('el doble toque hace un solo pedido', async () => {
  contesta({ ok: true, saleId: 'v1', abierta: true });
  const p = abre();
  p.hoja().onIgual();
  p.hoja().onIgual();
  await pasa();
  await p.toca();
  expect(m.empezar).toHaveBeenCalledTimes(1);
  expect(m.irACompra).toHaveBeenCalledExactlyOnceWith('v1');
});

describe('Alguien tomó su lugar (`lugar_tomado`): al salón', () => {
  beforeEach(() => contesta({ ok: false, motivo: 'lugar_tomado' }));
  it('sigue ocupado mientras llega Elegir lugar', async () => {
    const p = abre();
    await p.toca();
    expect(m.replace).toHaveBeenCalledExactlyOnceWith('/clase/c1?tomado=1');
    expect(p.hoja().ocupado).toBe(true);
  });
  it.each([
    ['falló', () => m.visto.mockRejectedValue(new Error('red'))],
    ['contestó que no', () => m.visto.mockResolvedValue({ ok: false, error: 'x' })],
  ])('si anotar el aviso como visto %s, el aviso vuelve a salir: suelta el botón y la ✕', async (_n, falla) => {
    falla();
    const p = abre();
    await p.toca();
    expect(m.replace).toHaveBeenCalledExactlyOnceWith('/clase/c1?tomado=1');
    expect(p.hoja().ocupado).toBe(false);
    await p.toca();
    expect(m.empezar).toHaveBeenCalledTimes(2);
  });
  it('también si falla después de que ella tocó', async () => {
    let falla!: (e: Error) => void;
    m.visto.mockReturnValue(new Promise((_, no) => (falla = no)));
    const p = abre();
    await p.toca();
    expect(p.hoja().ocupado).toBe(true);
    falla(new Error('red'));
    await pasa();
    expect(p.hoja().ocupado).toBe(false);
  });
});
