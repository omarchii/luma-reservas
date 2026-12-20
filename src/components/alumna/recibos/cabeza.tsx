import Link from 'next/link';
import type { ReactNode } from 'react';
import { CabeceraHija, CerrarHija } from '@/components/alumna/cerrar-hija';
import { ET } from '@/components/alumna/et';
import { Migas } from '@/components/alumna/migas';
import { aTextLink } from '@/components/alumna/text-link';
import { cn } from '@/lib/utils';

/**
 * La cabeza de Pagos y recibos y del recibo: la de las hijas de Tu cuenta (`CuentaCabeza`, D-32), con la ✕ que regresa a
 * su madre (de la lista a Tu cuenta, del recibo a la lista). En computadora, las migas del dibujo: «Cuenta · Tus compras»
 * en la lista y «Cuenta · Pagos y recibos», las dos ligas, en el recibo (`hijaP` de `mas-3e-p.js`).
 */
export function RecibosCabeza({ et, titulo, regresa, migaMedia }: { et: string; titulo: ReactNode; regresa: { href: string; nombre: string }; migaMedia?: { href: string; nombre: string } }) {
  return (
    <>
      <CabeceraHija madre={regresa} className="mb-2" />
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between lg:gap-4">
        <div className="flex min-w-0 flex-col gap-1.5 lg:gap-2">
          <p className={ET}>
            <span className="lg:hidden">{et}</span>
            <span className="hidden lg:inline">
              <Migas href="/cuenta" liga="Cuenta">
                {migaMedia ? (
                  <Link href={migaMedia.href} className={cn(aTextLink, 'text-sm leading-[21px] font-medium tracking-normal normal-case')}>
                    <span>{migaMedia.nombre}</span>
                  </Link>
                ) : (
                  et
                )}
              </Migas>
            </span>
          </p>
          <h1 className="font-heading text-(length:--a-l-h1) leading-[1.1] tracking-[-0.025em] outline-none lg:text-[40px]">{titulo}</h1>
        </div>
        <CerrarHija href={regresa.href} nombre={regresa.nombre} className="hidden lg:grid" />
      </div>
    </>
  );
}
