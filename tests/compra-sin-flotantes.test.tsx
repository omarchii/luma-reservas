import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('react', async (o) => ({ ...(await o<typeof import('react')>()), ...(await import('./helpers/ganchos')).ganchos }));
const en = vi.hoisted(() => ({ ruta: '/paquetes' }));
vi.mock('next/navigation', () => ({ usePathname: () => en.ruta, useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('@/app/alumna/_acciones/mis-clases', () => ({ metaVistaAction: vi.fn(async () => ({ ok: true })) }));
vi.mock('@/components/alumna/espera/oferta', () => ({ OfertaVentana: () => null }));

import { metaVistaAction } from '@/app/alumna/_acciones/mis-clases';
import { MetaLograda } from '@/components/alumna/camino/meta-lograda';
import { OfertaAviso } from '@/components/alumna/espera/oferta-aviso';
import type { OfertaVista } from '@/lib/alumna/espera';
import type { Celebracion } from '@/lib/alumna/metas';
import { montar, type Elemento } from './helpers/ganchos';

/*
 * En la compra (`/compra/*`) no salen la oferta ni la meta encima (I3 de la revisión de T3): sus botones navegan con el
 * router y esa página se deja con carga completa (R2). La meta tampoco se anota como vista: sale después, fuera de la compra.
 */

const AHORA = '2026-12-09T15:00:00.000Z';
const oferta = { classId: 'c1', oferta: { id: 'o1', expiresAt: '2026-12-09T15:30:00.000Z' } } as unknown as OfertaVista;
const meta = { n: 10, metas: [10, 25], clase: null } as unknown as Celebracion;
const nada = () => undefined;

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('window', { addEventListener: nada, removeEventListener: nada, dispatchEvent: nada, setInterval: () => 0, clearInterval: nada, setTimeout: () => 0, clearTimeout: nada, sessionStorage: { getItem: () => null, setItem: nada } });
  vi.stubGlobal('document', { addEventListener: nada, removeEventListener: nada, visibilityState: 'visible' });
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const pinta = async (ruta: string, f: () => unknown) => {
  en.ruta = ruta;
  const p = montar(f);
  for (let i = 0; i < 5; i++) await Promise.resolve();
  const arbol = p.arbol as Elemento | null;
  p.quitar();
  return arbol;
};
const laOferta = () => OfertaAviso({ ofertas: [oferta], ahora: AHORA });
const laMeta = () => MetaLograda({ meta, coach: null });

describe('Encima de la compra no sale nada', () => {
  it('«Se liberó tu lugar»: en /paquetes sí, en /compra/x no', async () => {
    expect(await pinta('/paquetes', laOferta)).not.toBeNull();
    expect(await pinta('/compra/x', laOferta)).toBeNull();
  });
  it('la meta lograda: en /paquetes sí (y al cerrarla se anota); en /compra/x no, ni se anota', async () => {
    const m = await pinta('/paquetes', laMeta);
    expect(m).not.toBeNull();
    (m!.props.onClose as () => void)();
    expect(vi.mocked(metaVistaAction).mock.calls).toEqual([[{ n: 10 }]]);
    vi.mocked(metaVistaAction).mockClear();
    expect(await pinta('/compra/x', laMeta)).toBeNull();
    expect(metaVistaAction).not.toHaveBeenCalled();
  });
});
