import Link from 'next/link';
import type { ReactNode } from 'react';
import { enCompra } from '@/components/alumna/compra/ir-a-compra';

/**
 * La liga de un aviso de la bandeja (Tus avisos y la campana). Los avisos de la compra llevan a su compra (`/compra/<venta>`,
 * spec 3b §6.7), y a la compra se entra siempre con carga completa, también desde la campana (spec 3b §3; R2 del plan):
 * la CSP abierta a la pasarela vive solo en esa página. Ahí, una liga normal; a las demás pantallas, con el router.
 */
export function LigaDelAviso({ href, className, children }: { href: string; className?: string; children: ReactNode }) {
  if (enCompra(href)) {
    return (
      <a href={href} className={className}>
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={className}>
      {children}
    </Link>
  );
}
