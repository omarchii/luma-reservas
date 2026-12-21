import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('react', async (o) => ({ ...(await o<typeof import('react')>()), ...(await import('./helpers/ganchos')).ganchos, useId: () => 'id', useTransition: () => [false, (f: () => void) => f()] }));
const m = vi.hoisted(() => ({ ofertaALaVista: (() => {}) as (si: boolean) => void }));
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
import { EsperaRail } from '@/components/alumna/espera/clase-espera';
import { RelojApartado } from '@/components/alumna/compra/reloj-apartado';
import { Flota } from '@/components/alumna/espera/oferta-aviso';
import { useReservar } from '@/components/alumna/reservar/lugar-panel';
import type { Clase } from '@/lib/alumna/clase';
import type { Espera } from '@/lib/alumna/espera';
import type { MiLugarEnPago } from '@/lib/compra/lugar';
import { buscar, ganchos, montar, type Elemento } from './helpers/ganchos';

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

describe('El reloj del aviso chico (R31)', () => {
  it('junto a «Tu lugar está apartado», en computadora solo el tiempo; en celular y tableta, «Te quedan 6:12» (R37)', async () => {
    const c = montar(() => ApartadoFlota({ pagando: { ...MIO, saleId: 'v3' }, ahora: AHORA }));
    ((c.arbol as Elemento).props.ref as { current: unknown }).current = { checkVisibility: () => true };
    await vi.advanceTimersByTimeAsync(600);
    const flota = buscar(c.arbol, (e) => e.type === Flota)!;
    expect((flota.props.aviso as { titulo: string }).titulo).toBe('Tu lugar está apartado');
    const relojes: (string | undefined)[] = [];
    buscar((flota.props.aviso as { cuando: unknown }).cuando, (e) => {
      if (e.type === RelojApartado) relojes.push(`${String(e.props.className).includes('max-lg:hidden') ? 'compu' : 'celular'}: ${e.props.forma ?? 'completo'}`);
      return false;
    });
    expect(relojes).toEqual(['celular: te-quedan', 'compu: numero']);
    c.quitar();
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

describe('«Se acabó el tiempo.» encima de la columna de la lista de espera', () => {
  /** La clase se llenó: la columna pasa a la lista de espera debajo de la ventana. */
  const cambia = async (comprar: boolean, conVentana: boolean) => {
    const clase = { ...CLASE, date: '2026-11-30', time: '10:00', duration: 50, coach: { short: 'Cami' }, day: { eyebrowDia: 'HOY · LUNES 30', tag: 'HOY' }, ...(comprar && { comprar: { activo: true } }) } as unknown as Clase;
    const focus = vi.fn();
    vi.stubGlobal('document', { querySelector: (q: string) => (conVentana && q.includes('dialog') ? {} : null), getElementById: () => null, addEventListener: vi.fn(), removeEventListener: vi.fn() });
    let ponMomento!: (x: string) => void;
    const c = montar(() => {
      const [momento, pon] = ganchos.useState<string>('nada');
      ponMomento = pon;
      return EsperaRail({ espera: { entryId: null, otras: [], esperando: 0 } as unknown as Espera, clase, pantalla: 'llena', momento: momento as never });
    });
    const titulo = buscar(c.arbol, (e) => e.type === 'h2')!;
    (titulo.props.ref as { current: unknown }).current = { focus };
    ponMomento('otro');
    await vi.advanceTimersByTimeAsync(0);
    c.quitar();
    return focus.mock.calls.length;
  };
  it('el foco se queda en la ventana; sin ella, va al título; con el cobro apagado, como siempre', async () => {
    expect(await cambia(true, true)).toBe(0);
    expect(await cambia(true, false)).toBe(1);
    expect(await cambia(false, true)).toBe(1);
  });
});
