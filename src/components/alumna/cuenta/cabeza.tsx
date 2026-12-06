import { ChevronLeft } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { ET } from '@/components/alumna/et';
import { Marca } from '@/components/alumna/marca';
import { aTextLink } from '@/components/alumna/text-link';
import { cn } from '@/lib/utils';

type Props = {
  /** La etiqueta de arriba del título: «Mis datos», «Tu salud». */
  et: string;
  titulo: ReactNode;
  lead?: ReactNode;
  /** A dónde regresa: «Regresar» en celular y la liga de la etiqueta en computadora. */
  regresa: { href: string; nombre: string };
};

/**
 * La cabeza de una página de la cuenta (`pagF` en mas-2f.js). Celular: «Regresar» y la marca (`.cab`: el círculo a
 * 18 px de arriba y la página 8 px debajo de sus 76); debajo, la etiqueta y el título con 6 px entre ellos.
 * Computadora: «Cuenta · Mis datos» (la primera, liga de 44 px de alto como `.et .lnk`) y el título de 40 px, con 8.
 */
export function CuentaCabeza({ et, titulo, lead, regresa }: Props) {
  return (
    <>
      {/* `.cab` mide 76 con el círculo al centro: con los 20 px de arriba del armazón, 2 menos arriba y 10 más abajo. */}
      <div className="-mt-0.5 mb-2.5 flex h-10 items-center gap-3 lg:hidden">
        <Link
          href={regresa.href}
          aria-label={`Regresar a ${regresa.nombre}`}
          className="grid size-10 shrink-0 place-items-center rounded-full bg-ink text-background outline-none transition-colors duration-300 hover:bg-em focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-background motion-reduce:transition-none"
        >
          <ChevronLeft aria-hidden className="size-[18px]" strokeWidth={1.8} />
        </Link>
        <Marca className="ml-1" />
      </div>
      <div className="flex flex-col gap-1.5 lg:gap-2">
        <p className={ET}>
          <span className="lg:hidden">{et}</span>
          <span className="hidden lg:inline">
            <CuentaMigas et={et} regresa={regresa} />
          </span>
        </p>
        {/* `outline-none`, como los títulos de las hojas: Tu salud le manda el foco (con `tabindex=-1`) después de borrar. */}
        <h1 className="font-heading text-[30px] leading-[1.1] tracking-[-0.025em] outline-none lg:text-[40px]">{titulo}</h1>
        {lead ? <p className="text-[17px] leading-normal text-(--a-txt2)">{lead}</p> : null}
      </div>
    </>
  );
}

/**
 * «Cuenta · Mis datos» de computadora, dentro de la etiqueta (`ET`) de arriba del título. La primera es `.et .lnk`:
 * liga de 44 px de alto, sin mayúsculas ni espacio entre letras, carbón y 500. La usan `CuentaCabeza` y la página de
 * avisos de computadora («Cuenta · Avisos», que lleva la campana al final del renglón del título).
 */
export function CuentaMigas({ et, regresa }: Pick<Props, 'et' | 'regresa'>) {
  return (
    <>
      <Link href={regresa.href} className={cn(aTextLink, 'align-middle font-medium tracking-normal normal-case')}>
        <span>{regresa.nombre}</span>
      </Link>{' '}
      · {et}
    </>
  );
}
