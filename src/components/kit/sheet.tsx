'use client';

import { EYEBROW_CLASS } from './page-head';
import { Dialog } from '@base-ui/react/dialog';
import { X } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useSheetDrag } from './use-sheet-drag';

type FocusTarget = NonNullable<Dialog.Popup.Props['finalFocus']>;

export type SheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  /** Antetítulo chico arriba del título (kit .eyebrow), p. ej. la sección de donde sale la hoja. */
  eyebrow?: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  /** Botones de abajo: se quedan fijos mientras el contenido se desplaza. */
  footer?: ReactNode;
  className?: string;
  /** A dónde va el foco al abrir. Por omisión, al título; si abre un formulario corto, a su primer campo. */
  initialFocus?: React.RefObject<HTMLElement | null>;
  /** A dónde va el foco al cerrar. Por omisión, a lo que abrió la hoja. */
  finalFocus?: FocusTarget;
  onClickCapture?: (e: React.MouseEvent<HTMLDivElement>) => void;
  /** El ícono en su círculo arriba del título, D-33; con ícono el título va al centro (b1em, p1-linea.css:13-17). */
  icon?: ReactNode;
  /**
   * Sin la ✕ (DESIGN_RULES §6, «La ✕ solo donde no hay otra salida»): para la hoja que ya trae cómo salir sin decidir (un
   * «No…», «Cancelar», «Ahora no»). Se sigue cerrando con Esc, tocando afuera y, en celular, bajándola con la manija.
   */
  sinCerrar?: boolean;
};

/**
 * Lo que se abre encima (D-29 (5)): en el celular una hoja que sube desde abajo (libre-d.css:240-249) y se cierra con
 * la ✕ o arrastrando la manija; en computadora un cuadro de 460 al centro (libre-d.css:612). Sube una vez al abrirse,
 * no con cada toque de adentro (p5-v2.css:246-247). Con "Reducir movimiento" solo aparece.
 * Con `icon`, la forma de D-33: el ícono en su círculo blanco arriba y el título (y su línea) al centro.
 */
export function Sheet({ open, onOpenChange, title, eyebrow, description, children, footer, className, initialFocus, finalFocus, onClickCapture, icon, sinCerrar = false }: SheetProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  const drag = useSheetDrag({ onDismiss: () => onOpenChange(false) });
  // Si se abre o se cierra por otro lado, el arrastre de antes ya no cuenta.
  const [prevOpen, setPrevOpen] = useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) drag.clear();
  } else if (open && drag.dismissed) {
    // Se soltó abajo y quien la usa no la cerró (está guardando, o primero pregunta): regresa a su lugar. Si se cierra,
    // `open` ya viene en false en este mismo dibujo y termina de bajar desde donde quedó.
    drag.clear();
  }

  return (
    <Dialog.Root open={open} onOpenChange={(next) => onOpenChange(next)} onOpenChangeComplete={(o) => { if (!o) drag.reset(); }}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-40 bg-scrim transition-opacity duration-[250ms] data-starting-style:opacity-0 data-ending-style:opacity-0 motion-reduce:transition-none" />
        <Dialog.Popup
          initialFocus={initialFocus ?? heading}
          finalFocus={finalFocus}
          onClickCapture={onClickCapture}
          data-dragging={drag.dragging ? '' : undefined}
          style={drag.style}
          className={cn(
            'fixed inset-x-0 bottom-0 z-50 flex max-h-[94dvh] flex-col rounded-t-[1.5rem] bg-background text-ink shadow-[0_-10px_40px_rgba(44,44,44,.12)] outline-none',
            'transition-[translate,opacity] duration-500 ease-ui data-dragging:transition-none motion-reduce:transition-none',
            'data-starting-style:translate-y-12 data-starting-style:opacity-0 data-ending-style:translate-y-12 data-ending-style:opacity-0',
            'lg:inset-auto lg:top-1/2 lg:left-1/2 lg:max-h-[86dvh] lg:w-[min(28.75rem,calc(100vw-2.5rem))] lg:-translate-x-1/2 lg:-translate-y-1/2 lg:rounded-[1.5rem] lg:shadow-[0_24px_60px_-20px_rgba(44,44,44,.3)]',
            'lg:transition-opacity lg:duration-[250ms] lg:motion-reduce:transition-none lg:data-starting-style:-translate-y-1/2 lg:data-ending-style:-translate-y-1/2',
            className,
          )}
        >
          {/* Manija para arrastrar hacia abajo (solo celular). La ✕ hace lo mismo para quien no arrastra. */}
          <div aria-hidden className="flex h-7 shrink-0 cursor-grab touch-none items-center justify-center lg:hidden" {...drag.handle}>
            <span className="h-1 w-10 rounded-full bg-(--line-2) opacity-50" />
          </div>
          <div className="relative flex shrink-0 items-start gap-3 px-6 pb-3 lg:px-8 lg:pt-8 lg:pb-4">
            <div className={cn('min-w-0 flex-1 pt-1.5', icon && 'flex flex-col items-center text-center')}>
              {/* Círculo de 56 con ícono de 26 en tierra (trazo 1.6); 12 hasta el título (16 de la hoja menos 4). */}
              {icon ? (
                <span aria-hidden className="mb-3 grid size-14 place-items-center rounded-full bg-surface text-em shadow-card [&_svg]:size-[1.625rem] [&_svg]:stroke-[1.6]">
                  {icon}
                </span>
              ) : null}
              {eyebrow ? <p className={cn('mb-1.5', EYEBROW_CLASS)}>{eyebrow}</p> : null}
              <Dialog.Title ref={heading} tabIndex={-1} className={cn('font-heading text-[1.5rem] leading-[1.15] outline-none', icon && 'text-balance')}>{title}</Dialog.Title>
              {description ? <Dialog.Description className="mt-1 text-base text-muted-ink">{description}</Dialog.Description> : null}
            </div>
            {/* Con ícono, la ✕ queda en su mismo lugar (los márgenes del encabezado) pero fuera del renglón: está a la altura
                del ícono y el título, abajo, usa todo el ancho (libre-d.css:242). */}
            {/* Con cn: la base se hunde a .975 y el de ícono a .94; sin cn quedarían las dos y decidiría el orden del CSS. */}
            {sinCerrar ? null : (
              <Dialog.Close aria-label="Cerrar" className={cn(buttonVariants({ variant: 'icono', size: 'icon' }), icon && 'absolute top-0 right-6 lg:top-8 lg:right-8')}>
                <X className="size-5" aria-hidden />
              </Dialog.Close>
            )}
          </div>
          {/* Con los botones fijos (`CuerpoHojaD33`), el espacio de abajo lo ponen ellos: así quedan pegados a la orilla. */}
          <div data-desplaza="" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pt-1 pb-7 has-[[data-botones=fijos]]:pb-0 lg:px-8">{children}</div>
          {footer ? (
            <div className="flex shrink-0 gap-2.5 border-t border-border bg-background px-6 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))] *:flex-1 lg:justify-end lg:rounded-b-[1.5rem] lg:px-8 lg:pt-4 lg:pb-7 lg:*:flex-none">
              {footer}
            </div>
          ) : null}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
