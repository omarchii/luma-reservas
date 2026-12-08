'use client';

import { EYEBROW_CLASS } from './page-head';
import { Dialog } from '@base-ui/react/dialog';
import { X } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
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
  /** A dónde va el foco al cerrar. Por omisión, a lo que abrió la hoja. */
  finalFocus?: FocusTarget;
  onClickCapture?: (e: React.MouseEvent<HTMLDivElement>) => void;
};

/**
 * Hoja para tareas cortas sin perder de vista la pantalla.
 * En computadora entra por la derecha (480 px) y deja ver lo de atrás con un velo.
 * En el celular sube desde abajo; se cierra con "Cerrar" o arrastrando la manija hacia abajo.
 * Con "Reducir movimiento" solo aparece, sin deslizarse.
 */
export function Sheet({ open, onOpenChange, title, eyebrow, description, children, footer, className, finalFocus, onClickCapture }: SheetProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  const drag = useSheetDrag({ onDismiss: () => onOpenChange(false) });
  // Si se abre o se cierra por otro lado, el arrastre de antes ya no cuenta.
  const [prevOpen, setPrevOpen] = useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) drag.clear();
  }

  return (
    <Dialog.Root open={open} onOpenChange={(next) => onOpenChange(next)} onOpenChangeComplete={(o) => { if (!o) drag.reset(); }}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-40 bg-[rgba(24,18,12,.44)] backdrop-blur-[3px] transition-opacity duration-(--t-base) data-starting-style:opacity-0 data-ending-style:opacity-0 motion-reduce:transition-none" />
        <Dialog.Popup
          initialFocus={heading}
          finalFocus={finalFocus}
          onClickCapture={onClickCapture}
          data-dragging={drag.dragging ? '' : undefined}
          style={drag.style}
          className={cn(
            'fixed inset-x-0 bottom-0 z-50 flex max-h-[calc(100dvh-28px)] flex-col rounded-t-xl bg-background text-ink shadow-lift outline-none',
            'transition-[translate] duration-(--t-sheet) ease-spring data-dragging:transition-none motion-reduce:transition-none',
            'data-starting-style:translate-y-[105%] data-ending-style:translate-y-[105%]',
            'lg:inset-x-auto lg:top-2.5 lg:right-2.5 lg:bottom-2.5 lg:max-h-none lg:w-[min(480px,calc(100vw-20px))] lg:rounded-xl',
            'lg:data-starting-style:translate-x-[calc(100%+24px)] lg:data-starting-style:translate-y-0 lg:data-ending-style:translate-x-[calc(100%+24px)] lg:data-ending-style:translate-y-0',
            className,
          )}
        >
          {/* Manija para arrastrar hacia abajo (solo celular). El botón "Cerrar" hace lo mismo para quien no arrastra. */}
          <div
            aria-hidden
            className="flex h-9 shrink-0 cursor-grab touch-none items-center justify-center lg:hidden"
            {...drag.handle}
          >
            <span className="h-1.5 w-10 rounded-full bg-input/60" />
          </div>
          <div className="flex shrink-0 items-start gap-3 pt-1 pr-3 pb-3 pl-5 lg:pt-5 lg:pr-4 lg:pb-4 lg:pl-7">
            <div className="min-w-0 flex-1 pt-1.5">
              {eyebrow ? <p className={cn('mb-1.5', EYEBROW_CLASS)}>{eyebrow}</p> : null}
              <Dialog.Title ref={heading} tabIndex={-1} className="font-heading text-[26px] leading-tight outline-none">{title}</Dialog.Title>
              {description ? <Dialog.Description className="mt-1 text-base text-muted-foreground">{description}</Dialog.Description> : null}
            </div>
            <Dialog.Close aria-label="Cerrar" className="flex size-12 shrink-0 items-center justify-center rounded-full bg-muted hover:bg-secondary">
              <X className="size-5" aria-hidden />
            </Dialog.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-1 pb-5 lg:px-7 lg:pb-6">{children}</div>
          {footer ? (
            <div className="flex shrink-0 gap-2.5 border-t border-border bg-background px-5 pt-3 pb-[calc(16px+env(safe-area-inset-bottom))] *:flex-1 lg:justify-end lg:px-7 lg:py-4 lg:*:flex-none">
              {footer}
            </div>
          ) : null}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
