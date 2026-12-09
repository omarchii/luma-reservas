import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/**
 * Varios renglones seguidos, con la línea fina entre uno y otro (`.b3-r+.b3-r`, p3-linea.css:45). Bajo el título de la
 * tarjeta (`h2`) no va línea: `>h2+*` es más específico que `>*+*` y gana.
 */
export const RENGLONES = 'flex flex-col [&>*+*]:border-t [&>h2+*]:border-t-0';

/** El título de una tarjeta (`.d-et`, libre-d.css:4; dentro de la tarjeta, `12 0 4`, p3-linea.css:43). */
export const TITULO_TARJETA = 'pt-3 pb-1 text-xs leading-normal font-semibold tracking-[.2em] text-muted-ink uppercase';

/**
 * La liga de texto suelta (`.c-tx`, libre-c.css:23-25): 44 de alto, 14/500, gap 6. En el celular va subrayada; en
 * computadora el subrayado sale al pasar el ratón (spec del panel §3, «Palabras»; p1-linea.css:5-6). Apagada a .5
 * (libre-c.css:24); al apretar se aclara a .6 (p5-v2.css:279). Son los mismos valores que `Button variant="link"`
 * (ui/button.tsx): si se cambia una, se cambia la otra (se unen en el paso 6).
 */
export const LIGA =
  'inline-flex min-h-11 flex-none items-center gap-1.5 rounded-md text-sm font-medium text-ink underline decoration-(--line-2) decoration-1 underline-offset-4 outline-none transition-colors duration-200 not-disabled:not-aria-busy:hover:text-em lg:no-underline lg:not-disabled:not-aria-busy:hover:underline not-disabled:not-aria-busy:active:opacity-60 focus-visible:ring-2 focus-visible:ring-(--em) focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-default disabled:not-aria-busy:opacity-50 aria-disabled:not-aria-busy:opacity-50 motion-reduce:transition-none';

/**
 * Un renglón que dice algo y no es liga (`.b3-r`, p3-linea.css:44-48): a la izquierda un círculo con ícono (`.d-ci`,
 * libre-d.css:20-21) o lo que se pase en `inicio` (una foto); en medio la etiqueta, el título, su apoyo y lo de abajo;
 * a la derecha, la acción. Es un `span` para poder ir dentro de un botón o de una liga.
 */
export function RenglonDato({
  icono,
  inicio,
  etiqueta,
  titulo,
  apoyo,
  abajo,
  accion,
  className,
  id,
}: {
  icono?: ReactNode;
  inicio?: ReactNode;
  etiqueta?: ReactNode;
  titulo: ReactNode;
  apoyo?: ReactNode;
  abajo?: ReactNode;
  accion?: ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <span id={id} className={cn('flex min-h-16 w-full items-center gap-3 py-2 text-left', className)}>
      {icono ? (
        <span aria-hidden className="grid size-10 flex-none place-items-center rounded-full bg-background shadow-[inset_0_0_0_1px_var(--line)] [&>svg]:size-5">
          {icono}
        </span>
      ) : (
        inicio
      )}
      <span className="flex min-w-0 flex-1 flex-col gap-px">
        {etiqueta ? <span className="text-[0.8125rem] leading-[1.35] text-muted-ink">{etiqueta}</span> : null}
        <span className="text-base leading-[1.3] font-medium [overflow-wrap:anywhere]">{titulo}</span>
        {apoyo ? <span className="text-sm leading-[1.35] text-muted-ink">{apoyo}</span> : null}
        {abajo ? <span className="mt-1 flex flex-wrap gap-x-4">{abajo}</span> : null}
      </span>
      {accion}
    </span>
  );
}
