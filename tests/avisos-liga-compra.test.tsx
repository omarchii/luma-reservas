import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { LigaDelAviso } from '@/components/alumna/avisos/liga-del-aviso';

// `next/link` marcado, para saber si la liga navega con el router o con carga completa.
vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a data-router="" href={href} {...rest}>
      {children}
    </a>
  ),
}));

/*
 * Los avisos de la compra llevan a su compra (`/compra/<venta>`, spec 3b §6.7), y a la compra se entra siempre con carga
 * completa, también desde la campana (spec 3b §3: la CSP abierta a la pasarela vive solo en esa página). Los demás avisos
 * siguen con el router.
 */
describe('la liga de un aviso', () => {
  it('a su compra: liga normal, sin el router', () => {
    const html = renderToStaticMarkup(<LigaDelAviso href="/compra/0b1c" className="x">Tu pago quedó</LigaDelAviso>);
    expect(html).toBe('<a href="/compra/0b1c" class="x">Tu pago quedó</a>');
  });

  it('a cualquier otra pantalla: con el router, como siempre', () => {
    expect(renderToStaticMarkup(<LigaDelAviso href="/mis-clases">Reserva confirmada</LigaDelAviso>)).toContain('data-router');
    expect(renderToStaticMarkup(<LigaDelAviso href="/comprar">x</LigaDelAviso>)).toContain('data-router');
  });
});
