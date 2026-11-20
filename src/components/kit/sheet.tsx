'use client';

import { Dialog } from '@base-ui/react/dialog';
import { X } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { sheetDragOffset, shouldCloseOnDrag } from './sheet-drag';

type FocusTarget = NonNullable<Dialog.Popup.Props['finalFocus']>;

export type SheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  /** Botones de abajo: se quedan fijos mientras el contenido se desplaza. */
  footer?: ReactNode;
  className?: string;
  /** Nombre para el lector cuando el título no basta (por omisión, el título). */
  'aria-label'?: string;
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
export function Sheet({ open, onOpenChange, title, description, children, footer, className, 'aria-label': ariaLabel, finalFocus, onClickCapture }: SheetProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  const start = useRef<number | null>(null);
  const [drag, setDrag] = useState<number | null>(null);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    start.current = e.clientY;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag(0);
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (start.current == null) return;
    setDrag(sheetDragOffset(e.clientY - start.current));
  };
  const onPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (start.current == null) return;
    const delta = e.clientY - start.current;
    start.current = null;
    setDrag(null);
    if (e.type === 'pointerup' && shouldCloseOnDrag(delta)) onOpenChange(false);
  };

  return (
    <Dialog.Root open={open} onOpenChange={(next) => onOpenChange(next)}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-40 bg-[rgba(44,44,44,.28)] transition-opacity duration-(--t-base) data-starting-style:opacity-0 data-ending-style:opacity-0 motion-reduce:transition-none" />
        <Dialog.Popup
          aria-label={ariaLabel}
          initialFocus={heading}
          finalFocus={finalFocus}
          onClickCapture={onClickCapture}
          data-dragging={drag != null ? '' : undefined}
          style={drag ? { translate: `0 ${drag}px` } : undefined}
          className={cn(
            'fixed inset-x-0 bottom-0 z-50 flex max-h-[calc(100dvh-28px)] flex-col rounded-t-xl bg-background text-ink shadow-lift outline-none',
            'transition-[translate] duration-(--t-sheet) ease-spring data-dragging:transition-none motion-reduce:transition-none',
            'data-starting-style:translate-y-[105%] data-ending-style:translate-y-[105%]',
            'md:inset-x-auto md:top-2.5 md:right-2.5 md:bottom-2.5 md:max-h-none md:w-[min(480px,calc(100vw-20px))] md:rounded-xl',
            'md:data-starting-style:translate-x-[calc(100%+24px)] md:data-starting-style:translate-y-0 md:data-ending-style:translate-x-[calc(100%+24px)] md:data-ending-style:translate-y-0',
            className,
          )}
        >
          {/* Manija para arrastrar hacia abajo (solo celular). El botón "Cerrar" hace lo mismo para quien no arrastra. */}
          <div
            aria-hidden
            className="flex h-6 shrink-0 cursor-grab touch-none items-center justify-center md:hidden"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerEnd}
            onPointerCancel={onPointerEnd}
          >
            <span className="h-1.5 w-10 rounded-full bg-input/60" />
          </div>
          <div className="flex shrink-0 items-start gap-3 py-1 pr-3 pl-5 pb-3 md:pt-5 md:pr-4 md:pb-4 md:pl-7">
            <div className="min-w-0 flex-1 pt-1.5">
              <Dialog.Title ref={heading} tabIndex={-1} className="font-heading text-[26px] leading-tight outline-none">{title}</Dialog.Title>
              {description ? <Dialog.Description className="mt-1 text-base text-muted-foreground">{description}</Dialog.Description> : null}
            </div>
            <Dialog.Close aria-label="Cerrar" className="flex size-12 shrink-0 items-center justify-center rounded-full bg-muted hover:bg-secondary">
              <X className="size-5" aria-hidden />
            </Dialog.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-1 pb-5 md:px-7 md:pb-6">{children}</div>
          {footer ? (
            <div className="flex shrink-0 gap-2.5 border-t border-border bg-background px-5 pt-3 pb-[calc(16px+env(safe-area-inset-bottom))] *:flex-1 md:justify-end md:px-7 md:py-4 md:*:flex-none">
              {footer}
            </div>
          ) : null}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
