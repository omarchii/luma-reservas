import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('react', async (o) => ({ ...(await o<typeof import('react')>()), ...(await import('./helpers/ganchos')).ganchos }));
vi.mock('@/app/alumna/_acciones/compra', () => ({ revisarCompraAccion: vi.fn(), reintentarCobroAccion: vi.fn(), empezarCompraAccion: vi.fn() }));
vi.mock('@/app/alumna/_acciones/compra-prueba', () => ({ pagoDePruebaAccion: vi.fn() }));
vi.mock('@/app/alumna/_acciones/horario', () => ({ reservarAction: vi.fn() }));
vi.mock('@/app/alumna/_acciones/espera', () => ({ tomarLugarAction: vi.fn() }));
vi.mock('next/navigation', () => ({ usePathname: () => '/compra/x', useRouter: () => ({}) }));
vi.mock('@/components/alumna/regresar-gesto', () => ({ useSalidaDelGesto: () => undefined }));

import { QuitaMarca } from '@/components/alumna/compra/marca-direccion';
import { envioDe } from '@/components/alumna/compra/pieza-cobro';
import { Resultado } from '@/components/alumna/compra/resultado';
import type { CompraParaAlumna } from '@/lib/compra/leer';
import type { DatosResultado } from '@/lib/compra/resultado';
import { buscar, montar } from './helpers/ganchos';

/* Tercera vuelta de T3: qué dice la pieza de prueba de cada respuesta (8) y la marca de la vuelta en la compra ya pagada (9). */

describe('envioDe: la respuesta de la pieza de prueba (spec 3b §17, caso 3)', () => {
  it('sin respuesta: `sin_red` (pudo salir)', () => expect(envioDe(null)).toBe('sin_red'));
  it('`ok: false`, un error que no dice si se movió: `enviado`, nunca `fallo`', () => expect(envioDe({ ok: false, message: 'x' })).toBe('enviado'));
  it('`false`, seguro que no movió nada: `fallo`', () => expect(envioDe({ ok: true, data: false })).toBe('fallo'));
  it('`true`: `enviado`', () => expect(envioDe({ ok: true, data: true })).toBe('enviado'));
});

describe('La marca se quita al montar el resultado', () => {
  const T = 1_796_831_473_000;
  let href: string;
  const reemplaza = (_e: unknown, _t: string, url: string) => {
    href = new URL(url, href).href;
  };
  const historia = { replaceState: vi.fn(reemplaza) };
  beforeEach(() => {
    vi.useFakeTimers();
    historia.replaceState = vi.fn(reemplaza);
    vi.stubGlobal('window', {
      history: historia,
      location: {
        get href() {
          return href;
        },
      },
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it.each(['1', String(T)])('`volvio=%s`: se va en el turno siguiente, por el `replaceState` de Next, y lo demás se queda', (v) => {
    href = `https://luma.test/compra/x?volvio=${v}&checkout_id=z`;
    const m = montar(() => QuitaMarca());
    // El Router (el padre) cambia `replaceState` después de los efectos de la página.
    const delRouter = vi.fn(reemplaza);
    historia.replaceState = delRouter;
    vi.advanceTimersByTime(0);
    expect(delRouter).toHaveBeenCalledWith(null, '', '/compra/x?checkout_id=z');
    m.quitar();
  });
  it('sin marca, o desmontada antes, no toca la dirección', () => {
    href = 'https://luma.test/compra/x';
    montar(() => QuitaMarca());
    vi.advanceTimersByTime(0);
    href = 'https://luma.test/compra/x?volvio=1';
    montar(() => QuitaMarca()).quitar();
    vi.advanceTimersByTime(0);
    expect(historia.replaceState).not.toHaveBeenCalled();
  });
  it('el resultado la lleva', () => {
    const compra = {
      saleId: 's',
      vista: { estado: 'pagada_sin_clase', claseDespues: null, porQuePerdio: null },
      paquete: { name: '12 clases', classes: 12, validityDays: 30 },
      totalCents: 210_000,
      clase: null,
    } as unknown as CompraParaAlumna;
    const datos: DatosResultado = { boleto: { numero: 12, unidad: 'clases', titulo: 'clases te quedan', sub: '' }, clase: null, ofertaId: null };
    const m = montar(() => Resultado({ compra, escribirUrl: null, datos }));
    expect(buscar(m.arbol, (e) => e.type === QuitaMarca)).not.toBeNull();
    m.quitar();
  });
});
