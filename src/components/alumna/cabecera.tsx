import { ChevronLeft } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { ET } from '@/components/alumna/et';
import { Marca } from '@/components/alumna/marca';
import { aTextLink, aTextLinkFija } from '@/components/alumna/text-link';
import { cn } from '@/lib/utils';

/*
 * La cabecera de las páginas hijas de la alumna (Tu camino, Todas mis clases, Congelar): en celular el círculo para
 * regresar con «LÜMA»; en computadora el renglón chico con su liga; y el título grande. Sin nada de servidor: la usan
 * también vistas de cliente.
 */

/** `.t1`: 30 px en celular, 40 en computadora. */
export const H1 = 'font-heading text-[30px] leading-[1.1] tracking-[-0.025em] [text-wrap:balance] lg:text-[40px]';

/** La cabecera de celular de las páginas hijas (`.cab` con `.circ`): el círculo carbón para regresar y «LÜMA». */
export function CabeceraCelular({ href, label }: { href: string; label: string }) {
  return (
    <div className="flex items-center gap-3 lg:hidden">
      <Link
        href={href}
        aria-label={label}
        className="grid size-10 shrink-0 place-items-center rounded-full bg-ink text-background outline-none transition-colors duration-300 hover:bg-em focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-background motion-reduce:transition-none"
      >
        <ChevronLeft aria-hidden className="size-4" strokeWidth={2} />
      </Link>
      <Marca className="ml-1" />
    </div>
  );
}

/** El renglón chico de arriba con su liga («Mis clases · Tu camino»): la liga, en minúsculas y con su línea en celular (`.et .lnk`). */
export function EtConLiga({ href, liga, children, className }: { href: string; liga: string; children: ReactNode; className?: string }) {
  return (
    <p className={cn(ET, className)}>
      <Link href={href} className={cn(aTextLink, aTextLinkFija, 'align-middle text-xs tracking-normal normal-case')}>
        <span>{liga}</span>
      </Link>{' '}
      · {children}
    </p>
  );
}
