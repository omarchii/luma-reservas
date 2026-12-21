import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('react', async (o) => ({ ...(await o<typeof import('react')>()), ...(await import('./helpers/ganchos')).ganchos, useTransition: () => [false, (f: () => void) => f()] }));
const m = vi.hoisted(() => ({ ofertaALaVista: (_si: boolean) => {} }));
vi.mock('next/navigation', () => {
  const router = { refresh: vi.fn(), push: vi.fn() };
  return { useRouter: () => router, usePathname: () => '/', useSearchParams: () => new URLSearchParams() };
});
vi.mock('@/app/alumna/_acciones/compra', () => ({ empezarCompraAccion: vi.fn(), revisarCompraAccion: vi.fn() }));
vi.mock('@/app/alumna/_acciones/horario', () => ({ reservarAction: vi.fn() }));
vi.mock('@/app/alumna/_acciones/espera', () => ({ tomarLugarAction: vi.fn(), soltarLugarAction: vi.fn(), salirDeListaAction: vi.fn(), anotarmeAction: vi.fn() }));
vi.mock('@/components/alumna/espera/oferta-aviso', async (o) => {
  const { useState } = (await import('./helpers/ganchos')).ganchos;
  const useOfertaALaVista = (activo: boolean) => {
    const [si, pon] = useState(false);
    m.ofertaALaVista = pon;
    return activo && si;
  };
  return { ...(await o<object>()), useAvisoLibre: (activo: boolean) => activo, useOfertaALaVista };
});

import { ApartadoAcabo, ApartadoFlota } from '@/components/alumna/compra/apartado-horario';
import { Flota } from '@/components/alumna/espera/oferta-aviso';
import { useReservar } from '@/components/alumna/reservar/lugar-panel';
import type { Clase } from '@/lib/alumna/clase';
import type { MiLugarEnPago } from '@/lib/compra/lugar';
import { buscar, montar, type Elemento } from './helpers/ganchos';

/* N5 de la compra (T8c), en el horario: volver con «Atrás» desde la compra y el aviso chico junto al de la oferta. */

const AHORA = '2026-11-30T14:00:00.000Z';
const MIO: MiLugarEnPago = { saleId: 'v1', reformerId: 'r3', reformer: 3, hasta: '2026-11-30T14:06:12.000Z', typeId: 't12', priceCents: 210000, classes: 12, validityDays: 30 };
const CLASE = { id: 'c1', seats: [], suggestedId: null, razon: null, credit: { kind: 'sin' } } as unknown as Clase;
const oyentes = new Map<string, (e: unknown) => void>();
const reload = vi.fn();

beforeEach(() => {
  vi.useFakeTimers({ now: Date.parse(AHORA) });
  vi.clearAllMocks();
  oyentes.clear();
  const oye = { addEventListener: (n: string, f: (e: unknown) => void) => void oyentes.set(n, f), removeEventListener: (n: string) => void oyentes.delete(n) };
  const guardado = new Map<string, string>();
  vi.stubGlobal('window', { ...oye, location: { reload }, sessionStorage: { getItem: (k: string) => guardado.get(k) ?? null, setItem: (k: string, v: string) => void guardado.set(k, v) } });
  vi.stubGlobal('document', { ...oye, visibilityState: 'visible' });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('«Atrás» desde la compra devuelve la página tal cual (bfcache)', () => {
  it('el horario con el cobro encendido se carga de nuevo, aunque ya no tenga su lugar', () => {
    const c = montar(() => ApartadoAcabo({ pagando: null, ahora: AHORA }));
    oyentes.get('pageshow')!({ persisted: false });
    expect(reload).not.toHaveBeenCalled();
    oyentes.get('pageshow')!({ persisted: true });
    expect(reload).toHaveBeenCalledTimes(1);
    c.quitar();
  });
  it('Elegir lugar, solo con el cobro encendido', () => {
    const c = montar(() => useReservar({ ...CLASE, comprar: { activo: true } } as unknown as Clase));
    oyentes.get('pageshow')!({ persisted: true });
    expect(reload).toHaveBeenCalledTimes(1);
    c.quitar();
    const apagado = montar(() => useReservar(CLASE));
    expect(oyentes.has('pageshow')).toBe(false);
    apagado.quitar();
  });
});

describe('El aviso de su lugar apartado y el de la oferta van en el mismo sitio', () => {
  // Otra compra en cada prueba: el aviso sale una vez por compra.
  const abre = (saleId: string) => {
    const pagando = { ...MIO, saleId };
    const c = montar(() => ApartadoFlota({ pagando, ahora: AHORA }));
    ((c.arbol as Elemento).props.ref as { current: unknown }).current = { checkVisibility: () => true };
    return { quitar: c.quitar, sale: () => buscar(c.arbol, (e) => e.type === Flota) !== null };
  };
  it('espera un poco más que el de la oferta (400 ms)', async () => {
    const p = abre('v1');
    await vi.advanceTimersByTimeAsync(599);
    expect(p.sale()).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(p.sale()).toBe(true);
    p.quitar();
  });
  it('si aparece el de la oferta, se quita', async () => {
    const p = abre('v2');
    await vi.advanceTimersByTimeAsync(600);
    expect(p.sale()).toBe(true);
    m.ofertaALaVista(true);
    await vi.advanceTimersByTimeAsync(0);
    expect(p.sale()).toBe(false);
    p.quitar();
  });
});
