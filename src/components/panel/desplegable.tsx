'use client';

import { Popover } from '@base-ui/react/popover';
import type { ReactNode, Ref, RefObject } from 'react';
import { cn } from '@/lib/utils';

/**
 * La lista que se despliega bajo su botón, en computadora (`b4-men`, p4-linea.css:56): el filtro de Alumnas y el periodo de
 * Reportes. Siempre debajo del botón: si no cabe entera, se recorre por dentro. En celular y tableta va una `HojaD33`.
 */
export function Desplegable({
  abierta,
  onOpenChange,
  boton,
  titulo,
  tituloALaVista = false,
  alinear = 'start',
  initialFocus,
  className,
  children,
}: {
  abierta: boolean;
  onOpenChange: (abierta: boolean) => void;
  boton: { className: string; children: ReactNode; 'aria-label'?: string; 'aria-busy'?: boolean };
  titulo: string;
  /** El título arriba, al centro; sin esto, solo para el lector. */
  tituloALaVista?: boolean;
  alinear?: 'start' | 'end';
  initialFocus?: RefObject<HTMLElement | null>;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Popover.Root open={abierta} onOpenChange={onOpenChange}>
      <Popover.Trigger {...boton} />
      <Popover.Portal>
        <Popover.Positioner side="bottom" align={alinear} sideOffset={8} collisionPadding={12} collisionAvoidance={{ side: 'none', align: 'shift', fallbackAxisSide: 'none' }} className="z-40">
          <Popover.Popup
            initialFocus={initialFocus}
            className={cn(
              'max-h-(--available-height) w-[min(23.125rem,var(--available-width))] overflow-y-auto overscroll-contain rounded-[1.25rem] bg-surface px-[1.125rem] py-1 shadow-[0_18px_50px_-18px_rgba(44,44,44,.32),0_0_0_1px_var(--line)] outline-none transition-[opacity,translate] duration-200 ease-ui data-ending-style:opacity-0 data-starting-style:-translate-y-1 data-starting-style:opacity-0 motion-reduce:transition-none',
              className,
            )}
          >
            <Popover.Title className={tituloALaVista ? 'text-center font-heading text-[1.25rem] leading-[1.2]' : 'sr-only'}>{titulo}</Popover.Title>
            {children}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** Una opción de la lista, igual en el desplegable y en la hoja (`d-pe`, libre-d.css:93-101): el ícono en su círculo, el nombre y su frase. */
export function OpcionDeLista({
  ref,
  puesta,
  icono,
  nombre,
  frase,
  fin,
  onClick,
  className,
  claseFrase,
  'aria-label': etiqueta,
}: {
  ref?: Ref<HTMLButtonElement>;
  puesta: boolean;
  icono: ReactNode;
  nombre: string;
  frase?: string;
  /** Lo del final del renglón: cuántas, o la flecha de otro paso. */
  fin?: ReactNode;
  onClick: () => void;
  className?: string;
  claseFrase?: string;
  'aria-label'?: string;
}) {
  return (
    <button
      ref={ref}
      type="button"
      aria-pressed={puesta}
      aria-label={etiqueta}
      onClick={onClick}
      className={cn(
        'group/op flex min-h-16 w-full items-center gap-3.5 border-t border-line py-2.5 text-left outline-none first:border-t-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink lg:min-h-[3.625rem] lg:py-2',
        className,
      )}
    >
      <span
        aria-hidden
        className={cn(
          'grid size-10 shrink-0 place-items-center rounded-full transition-colors duration-200 ease-ui motion-reduce:transition-none',
          puesta ? 'bg-ink text-luma-ivory' : 'bg-background shadow-[inset_0_0_0_1px_var(--line)]',
        )}
      >
        {icono}
      </span>
      <span className="flex min-w-0 flex-1 flex-col leading-[1.35]">
        <b className="text-[1rem] font-medium transition-colors duration-200 lg:group-hover/op:text-em">{nombre}</b>
        {frase ? <em className={cn('text-[0.875rem] text-muted-ink not-italic', claseFrase)}>{frase}</em> : null}
      </span>
      {fin}
    </button>
  );
}
