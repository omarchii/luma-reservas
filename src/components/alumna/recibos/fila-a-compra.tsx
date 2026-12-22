import type { ReactNode } from 'react';

/**
 * Un renglón de Pagos y recibos que no abre un recibo sino su compra (`/compra/<saleId>`): el pago confirmándose y el
 * cobrado de más (DIBUJO-p, punto 4; DIBUJO-r, punto 7). A la compra se entra siempre con carga completa (R2): una liga
 * normal (`<a>`), nunca `<Link>`; así también se abre sin JS y en otra pestaña.
 */
export function FilaACompra({ saleId, aria, className, children }: { saleId: string; aria: string; className: string; children: ReactNode }) {
  return (
    <a href={`/compra/${encodeURIComponent(saleId)}`} aria-label={aria} className={className}>
      {children}
    </a>
  );
}
