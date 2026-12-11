import { cn } from '@/lib/utils';

/**
 * Una liga suelta («Cambiar correo», «Ahora no…»): carbón, 500, en 44 px de alto. Bajo 1024, de 14 px y sin línea (D-61);
 * en computadora, del tamaño de su texto y con la línea al pasar el cursor (`.a-lnk` en alumna.css). Para un <Link>, usar
 * `aTextLink` y poner el texto dentro de un <span>.
 */
export const aTextLink =
  'a-lnk inline-flex min-h-11 items-center gap-2 rounded-sm font-medium text-ink outline-none max-lg:text-[14px] focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50';

export function ATextLink({ className, type = 'button', children, ...props }: React.ComponentProps<'button'>) {
  return (
    <button type={type} className={cn(aTextLink, className)} {...props}>
      <span>{children}</span>
    </button>
  );
}

/**
 * Una liga dentro de un texto: en 600 y sin línea en todos los anchos (D-61); en computadora, la línea sale al pasar el
 * cursor o al enfocarla (decisión del 2026-12-02).
 */
export const aInlineLink = 'rounded-sm font-semibold text-ink decoration-1 underline-offset-[3px] outline-none focus-visible:ring-2 focus-visible:ring-ink lg:hover:underline lg:hover:decoration-2 lg:focus-visible:underline';
