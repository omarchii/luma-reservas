'use client';

import type { ReactNode } from 'react';
import { irACompra } from '@/components/alumna/compra/ir-a-compra';

/**
 * Un renglón de Pagos y recibos que no abre un recibo sino su compra (`/compra/<saleId>`): el pago confirmándose y el
 * cobrado de más (DIBUJO-p, punto 4; DIBUJO-r, punto 7). A la compra se entra siempre con carga completa (R2): nunca `<Link>`.
 */
export function FilaACompra({ saleId, aria, className, children }: { saleId: string; aria: string; className: string; children: ReactNode }) {
  return (
    <button type="button" aria-label={aria} className={className} onClick={() => irACompra(saleId)}>
      {children}
    </button>
  );
}
