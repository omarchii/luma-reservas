import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/**
 * El renglón que se toca y se pinta (bloque 5; p3-linea.css:44-52, p5-v2.css:23-30): 64 de alto, lo de la izquierda
 * (un ícono o un círculo con ícono), el título, una línea de abajo si hay algo pendiente, un número en serif tierra
 * (Publicar) y la flecha. Al pasar el ratón se pinta (marfil, 3 px arriba y abajo, 12 de lado, radio 16) y la flecha
 * avanza 4 px y se pone carbón; al apretar se hunde. Con menos movimiento, sin transición.
 */
export function RenglonLiga({
  href,
  icono,
  titulo,
  detalle,
  numero,
  ariaLabel,
  className,
}: {
  href: string;
  icono?: ReactNode;
  titulo: ReactNode;
  detalle?: ReactNode;
  numero?: number;
  ariaLabel?: string;
  className?: string;
}) {
  return (
    <Link
      href={href}
      aria-label={ariaLabel}
      className={cn(
        'group relative flex min-h-16 items-center gap-3 py-2 text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink motion-safe:transition-transform motion-safe:ease-ui motion-safe:active:scale-[.98]',
        className,
      )}
    >
      {/* Se pinta al pasar el ratón (p5-v2.css:28-29): 3 px arriba y abajo, 12 de lado, radio 16. */}
      {/* rounded-[1rem], no rounded-2xl: en este proyecto rounded-2xl mide 28 (globals.css:79). */}
      <span aria-hidden className="absolute -inset-x-3 inset-y-[3px] rounded-[1rem] bg-background opacity-0 group-hover:opacity-100 motion-safe:transition-opacity motion-safe:duration-250 motion-safe:ease-ui" />
      {icono ? (
        <span aria-hidden className="relative flex shrink-0">
          {icono}
        </span>
      ) : null}
      <span className="relative flex min-w-0 flex-1 flex-col gap-px">
        <span className="text-base leading-[1.3] font-medium">{titulo}</span>
        {detalle ? <span className="text-sm leading-[1.35] text-muted-ink">{detalle}</span> : null}
      </span>
      {numero ? <strong className="relative font-heading text-xl font-normal text-hi">{numero}</strong> : null}
      <ChevronRight
        className="relative size-[1.125rem] shrink-0 text-muted-ink group-hover:translate-x-1 group-hover:text-ink motion-safe:transition-[translate,color] motion-safe:duration-250 motion-safe:ease-ui"
        aria-hidden
      />
    </Link>
  );
}
