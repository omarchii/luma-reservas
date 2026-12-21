import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('react', async (o) => ({ ...(await o<typeof import('react')>()), ...(await import('./helpers/ganchos')).ganchos }));
const ruta = vi.hoisted(() => ({ hoy: '/' }));
vi.mock('next/navigation', () => ({ usePathname: () => ruta.hoy }));

// `react` se carga aquí, antes de `resetModules`: así sus ganchos son los mismos de `montar` en todos los documentos.
import { useState } from 'react';
import { montar } from './helpers/ganchos';

/*
 * La guarda de la CSP de la compra (T4e, R2): si el router sacó a la alumna de `/compra/*` (un `redirect` del servidor al
 * releer, una liga del router), la página se carga entera una vez, para no seguir con la CSP abierta a la pasarela. Y si la metió,
 * también: sin esa CSP, la pieza de la tarjeta no abriría.
 */
const recargar = vi.fn();
beforeEach(() => {
  vi.resetModules(); // cada prueba, un documento nuevo
  recargar.mockReset();
  vi.stubGlobal('window', { location: { reload: recargar } });
});
afterEach(() => vi.unstubAllGlobals());

/** La guarda del documento de ahora. */
const guarda = async () => (await import('@/components/alumna/compra/guarda-compra')).GuardaCompra;
/** Abre el documento en la primera ruta y pasa por las demás con el router. */
async function recorre(...rutas: string[]) {
  const GuardaCompra = await guarda();
  for (const r of rutas) {
    ruta.hoy = r;
    // Se monta otra vez en cada ruta: ni así olvida dónde se cargó el documento.
    montar(() => GuardaCompra());
  }
}

describe('La guarda de la compra', () => {
  it('cargada en la compra y fuera de ella por el router: se carga entera, a donde sea que fue', async () => {
    for (const fuera of ['/cuenta/pagos/v1', '/clase/c1', '/', '/entrar', '/comprar', '/textos']) {
      vi.resetModules();
      recargar.mockReset();
      await recorre('/compra/v1', fuera);
      expect(recargar, fuera).toHaveBeenCalledTimes(1);
    }
  });

  it('también sin volver a montarse: cuando cambia la ruta', async () => {
    const GuardaCompra = await guarda();
    ruta.hoy = '/compra/v1';
    let pinta!: (n: number) => void;
    montar(() => {
      pinta = useState(0)[1];
      return GuardaCompra();
    });
    ruta.hoy = '/cuenta/pagos/v1';
    pinta(1);
    await Promise.resolve();
    expect(recargar).toHaveBeenCalledTimes(1);
  });

  it('una sola vez, aunque siga moviéndose mientras se recarga', async () => {
    await recorre('/compra/v1', '/clase/c1', '/', '/mis-clases');
    expect(recargar).toHaveBeenCalledTimes(1);
  });

  it('no hace bucle: la página ya recargada es otro documento, fuera de la compra', async () => {
    await recorre('/compra/v1', '/clase/c1');
    recargar.mockReset();
    vi.resetModules();
    await recorre('/clase/c1', '/');
    expect(recargar).not.toHaveBeenCalled();
  });

  it('en la compra, o de una compra a otra, no recarga', async () => {
    await recorre('/compra/v1', '/compra/v1', '/compra/v2');
    expect(recargar).not.toHaveBeenCalled();
  });

  it('entre las demás pantallas, tampoco («/comprar» no es la compra)', async () => {
    await recorre('/', '/comprar', '/paquetes', '/cuenta');
    expect(recargar).not.toHaveBeenCalled();
  });

  it('si el router la metió a la compra, se carga entera una vez, y ya cargada ahí no hace bucle', async () => {
    await recorre('/clase/c1', '/compra/v1', '/compra/v2');
    expect(recargar).toHaveBeenCalledTimes(1);
    recargar.mockReset();
    vi.resetModules();
    await recorre('/compra/v1', '/compra/v1');
    expect(recargar).not.toHaveBeenCalled();
  });

  it('reconoce la compra como el proxy, que le abre la CSP también con la ruta codificada', async () => {
    await recorre('/%63ompra/v1', '/');
    expect(recargar).toHaveBeenCalledTimes(1);
  });
});

describe('Dónde vive', () => {
  it('en el layout de toda la alumna: también cubre Entrar, los textos y su 404', async () => {
    const { readFileSync } = await import('node:fs');
    expect(readFileSync('src/app/alumna/layout.tsx', 'utf8')).toContain('<GuardaCompra />');
  });
});
