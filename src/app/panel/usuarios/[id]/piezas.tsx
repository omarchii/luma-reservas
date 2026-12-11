'use client';

import { ChevronRight, CircleAlert, CirclePause, Mail } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import { Spinner } from '@/components/publish/spinner';
import { describedBy } from '@/lib/aria-campo';
import { prefersReducedMotion } from '@/lib/breakpoints';
import { cn } from '@/lib/utils';
import type { EstadoDeCuenta } from './cuenta';

/** La tarjeta de la línea (`d-tj`, libre-d.css:5): blanca, radio 24, sombra suave. */
export const TARJETA = 'rounded-card bg-surface shadow-card';

/** Los renglones de apoyo de una hoja en su tarjeta blanca (`b5v-bl`, p5-v2.css:47-48; 24 en computadora, libre-d.css:63), a la izquierda y a 4 uno de otro (`b1-pie+b1-pie`, p1-linea.css:45). */
export function BloqueApoyo({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn(TARJETA, 'flex flex-col gap-1 px-5 py-[1.125rem] lg:p-6 text-left [&_p]:justify-start [&_p]:text-left', className)}>{children}</div>;
}

/**
 * El error en la página, en el lugar de su renglón (D-54): se mece al llegar y, si quedó fuera de la vista (los permisos de
 * hasta abajo), la página se recorre lo justo para que se vea.
 */
export function ErrorEnLinea({ children, className }: { children: string; className?: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    ref.current?.scrollIntoView({ block: 'nearest', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  }, []);
  return (
    <p ref={ref} role="alert" className={cn('mece flex scroll-my-28 items-start gap-1.5 text-left text-sm leading-[1.35] font-medium text-em', className)}>
      <CircleAlert aria-hidden className="size-[1.125rem] shrink-0" strokeWidth={1.8} />
      <span className="min-w-0">{children}</span>
    </p>
  );
}

/**
 * Una acción de «Su cuenta». En celular, un renglón (`d-pe`, libre-d.css:95-101) con su segunda línea; en computadora, un
 * botón de la franja (`b5y-a`, p5-v2.css:307-311): sin segunda línea (su correo y su puesto ya están en el título) y, con la
 * franja angosta, el círculo arriba y el nombre debajo. Se llama por su título; el detalle lo describe.
 */
export function AccionCuenta({
  id, como, icono, titulo, detalle, ocupado = false, apagado = false, onClick,
}: {
  id: string;
  como: 'renglon' | 'franja';
  icono: ReactNode;
  titulo: string;
  detalle?: string;
  ocupado?: boolean;
  /** Otra acción está corriendo. */
  apagado?: boolean;
  onClick: () => void;
}) {
  const franja = como === 'franja';
  return (
    <button
      type="button"
      id={id}
      aria-labelledby={`${id}-titulo`}
      aria-describedby={describedBy(!franja && detalle && `${id}-detalle`)}
      aria-busy={ocupado || undefined}
      aria-disabled={ocupado || apagado || undefined}
      onClick={() => {
        if (!ocupado && !apagado) onClick();
      }}
      className={cn(
        'group text-left outline-none focus-visible:ring-2 focus-visible:ring-(--em) aria-disabled:cursor-default aria-disabled:not-aria-busy:opacity-50 motion-safe:ease-ui motion-safe:active:not-aria-disabled:scale-[.98]',
        franja
          ? 'flex min-h-15 min-w-0 items-center gap-3 rounded-[1.125rem] py-2 pr-2.5 pl-2 not-aria-disabled:hover:bg-hueso motion-safe:transition-[transform,background-color] motion-safe:duration-200 motion-safe:active:not-aria-disabled:scale-[.97] @max-[48.75rem]:flex-col @max-[48.75rem]:justify-start @max-[48.75rem]:gap-2 @max-[48.75rem]:px-1 @max-[48.75rem]:py-2.5 @max-[48.75rem]:text-center'
          : 'flex min-h-16 w-full items-center gap-3.5 border-t border-line py-2.5 first:border-t-0 motion-safe:transition-transform motion-safe:duration-[160ms]',
      )}
    >
      <span
        aria-hidden
        className={cn(
          'grid shrink-0 place-items-center rounded-full bg-background text-ink shadow-[inset_0_0_0_1px_var(--line)] [&_svg]:size-5 [&_svg]:stroke-[1.8]',
          franja ? 'size-11 motion-safe:transition-transform motion-safe:duration-200 motion-safe:ease-ui motion-safe:group-hover:group-not-aria-disabled:-translate-y-0.5' : 'size-10',
        )}
      >
        {ocupado ? <Spinner className="size-5 border-2 border-current border-r-transparent" /> : icono}
      </span>
      {franja ? (
        <b id={`${id}-titulo`} className="max-w-full min-w-0 text-[0.9375rem] leading-[1.25] font-medium text-balance wrap-anywhere">
          {titulo}
        </b>
      ) : (
        <>
          <span className="flex min-w-0 flex-1 flex-col leading-[1.35]">
            <b id={`${id}-titulo`} className="text-base leading-[1.35] font-medium wrap-anywhere">
              {titulo}
            </b>
            {detalle ? (
              <em id={`${id}-detalle`} className="text-sm leading-[1.35] wrap-anywhere text-muted-ink not-italic">
                {detalle}
              </em>
            ) : null}
          </span>
          <ChevronRight aria-hidden className="size-[1.125rem] shrink-0 text-muted-ink" strokeWidth={1.8} />
        </>
      )}
    </button>
  );
}

/** El estado junto al puesto y el correo: ícono y palabra, sin caja (`estH`, p5-cuentas.js:202; p5-linea.css:223, 305-307). */
export function EstadoCuenta({ estado }: { estado: EstadoDeCuenta }) {
  if (estado === 'activa') {
    return (
      <span className="inline-flex items-center gap-[0.3125rem] text-sm leading-[1.4] font-medium text-muted-ink">
        <span aria-hidden className="size-[0.4375rem] rounded-full bg-current" />
        Activa
      </span>
    );
  }
  const Icono = estado === 'invitada' ? Mail : CirclePause;
  return (
    <span className="inline-flex items-center gap-[0.3125rem] text-sm leading-[1.4] font-medium text-em">
      <Icono aria-hidden className="size-[1.125rem]" strokeWidth={1.8} />
      {estado === 'invitada' ? 'Invitación enviada' : 'Desactivada'}
    </span>
  );
}
