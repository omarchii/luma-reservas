import { cn } from '@/lib/utils';

/**
 * Una liga suelta («Cambiar correo», «Ahora no…»): carbón, 500; en celular con su línea siempre y en computadora se dibuja
 * al pasar el cursor (`.a-lnk` en alumna.css). Para un <Link>, usar `aTextLink` y poner el texto dentro de un <span>.
 */
export const aTextLink =
  'a-lnk inline-flex min-h-11 items-center gap-2 rounded-sm font-medium text-ink outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50';

/** De antes de que toda liga suelta llevara su línea en celular: ya no cambia nada (lo hace `.a-lnk`). */
export const aTextLinkFija = 'a-lnk-fija';

/** Un `.btn.quieto` del dibujo (sin fondo ni línea) hecho con la liga: en celular se queda sin línea. Va junto a `aTextLink`. */
export const aQuieto = 'a-quieto';

export function ATextLink({ className, type = 'button', children, ...props }: React.ComponentProps<'button'>) {
  return (
    <button type={type} className={cn(aTextLink, className)} {...props}>
      <span>{children}</span>
    </button>
  );
}

/**
 * Una liga dentro de un texto. En celular, con su línea siempre (no se distingue solo por el color, lectura 5 del plan);
 * en computadora, en negritas y con la línea al pasar el cursor o al enfocarla (decisión del 2026-12-02).
 */
export const aInlineLink = 'rounded-sm font-medium text-ink underline decoration-1 underline-offset-[3px] outline-none hover:decoration-2 focus-visible:ring-2 focus-visible:ring-ink lg:font-semibold lg:no-underline lg:hover:underline lg:focus-visible:underline';
