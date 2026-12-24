import Link from 'next/link';
import type { ReactNode } from 'react';
import { CabeceraHija, CerrarHija } from '@/components/alumna/cerrar-hija';
import { ET } from '@/components/alumna/et';
import { Migas } from '@/components/alumna/migas';
import { aTextLink } from '@/components/alumna/text-link';
import { ACCOUNT_NAV } from '@/lib/alumna/menu';
import { cn } from '@/lib/utils';

type Props = {
  /** La etiqueta de arriba del título: «Mis datos», «Tu salud». */
  et: string;
  titulo: ReactNode;
  lead?: ReactNode;
  /** La madre: a donde regresa la ✕ («Regresar a Cuenta») y la liga de la etiqueta en computadora. */
  regresa: { href: string; nombre: string };
  /**
   * Una nieta de Tu cuenta (el recibo, hijo de Pagos y recibos): en computadora, las migas van «Cuenta · <migaMedia>», las
   * dos ligas (`hijaP` de `mas-3e-p.js`), en vez de «<regresa> · <et>». La ✕ sigue regresando a `regresa`.
   */
  migaMedia?: { href: string; nombre: string };
};

/**
 * La cabeza de una página de la cuenta (`pagF` en mas-2f.js), que es hija de Tu cuenta (D-32, 2026-12-06): sin campana,
 * con la ✕ en su lugar como única salida. Celular: LÜMA y la ✕ (`.cab` de las pestañas: 44 px a 16 de arriba); debajo,
 * la etiqueta a 24 de ella (a 84, como antes con el círculo de «Regresar») y el título con 6 px entre los dos.
 * Computadora: «Cuenta · Mis datos» (la primera, liga de 44 px de alto como `.et .lnk`) y el título de 40 px, con 8, y
 * la ✕ al final del renglón del título, abajo con él (donde va la campana en las pestañas, `ponCamp`).
 */
export function CuentaCabeza({ et, titulo, lead, regresa, migaMedia }: Props) {
  return (
    <>
      {/* 16 + 44 de la cabecera, 8 aquí y los 16 que deja quien la pone (`gap-4`): la etiqueta a 84. */}
      <CabeceraHija madre={regresa} className="mb-2" />
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between lg:gap-4">
        <div className="flex min-w-0 flex-col gap-1.5 lg:gap-2">
          <p className={ET}>
            <span className="lg:hidden">{et}</span>
            <span className="hidden lg:inline">
              {migaMedia ? (
                <Migas href={ACCOUNT_NAV.href} liga={ACCOUNT_NAV.label}>
                  <Link href={migaMedia.href} className={cn(aTextLink, 'text-sm leading-[21px] font-medium tracking-normal normal-case')}>
                    <span>{migaMedia.nombre}</span>
                  </Link>
                </Migas>
              ) : (
                <CuentaMigas et={et} regresa={regresa} />
              )}
            </span>
          </p>
          {/* `outline-none`, como los títulos de las hojas: Tu salud le manda el foco (con `tabindex=-1`) después de borrar. */}
          <h1 className="font-heading text-(length:--a-l-h1) leading-[1.1] tracking-[-0.025em] outline-none lg:text-[40px]">{titulo}</h1>
          {lead ? <p className="text-(length:--a-l-txt) leading-normal text-(--a-txt2)">{lead}</p> : null}
        </div>
        <CerrarHija href={regresa.href} nombre={regresa.nombre} className="hidden lg:grid" />
      </div>
    </>
  );
}

/**
 * «Cuenta · Mis datos» de computadora, dentro de la etiqueta (`ET`) de arriba del título (`Migas`). La usan `CuentaCabeza`,
 * Congelar y la página de avisos de computadora («Cuenta · Avisos», que lleva la campana al final del renglón del título).
 */
export function CuentaMigas({ et, regresa }: Pick<Props, 'et' | 'regresa'>) {
  return (
    <Migas href={regresa.href} liga={regresa.nombre}>
      {et}
    </Migas>
  );
}
