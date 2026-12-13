import Link from 'next/link';
import type { ReactNode } from 'react';
import { aTextLink } from '@/components/alumna/text-link';
import { cn } from '@/lib/utils';

/**
 * Las migas de computadora («Mis clases · Tu camino», «Cuenta · Escríbenos»), dentro de la etiqueta (`ET`) de arriba del
 * título. La liga es `.et .lnk`: 44 px de alto, 14 sobre 21, 500, carbón, sin mayúsculas ni espacio entre letras. Asienta
 * en la línea del renglón (sin `align-middle`), como en el dibujo: el «·» y la etiqueta, de 12, quedan en la misma línea
 * que el texto de la liga. Una sola para todas las hijas: `EtConLiga` y `CuentaMigas`.
 */
export function Migas({ href, liga, children }: { href: string; liga: string; children: ReactNode }) {
  return (
    // `data-apaga-con-aviso="migas"`: la página que lo pide (Mis datos en computadora, con el aviso largo) las apaga mientras
    // está el aviso; la transición de 150 ms y «reducir movimiento» vienen de alumna.css. Sola, no cambia nada.
    <span data-apaga-con-aviso="migas">
      <Link href={href} className={cn(aTextLink, 'text-sm leading-[21px] font-medium tracking-normal normal-case')}>
        <span>{liga}</span>
      </Link>{' '}
      · {children}
    </span>
  );
}
