'use client';

import { Dialog } from '@base-ui/react/dialog';
import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

type Props = {
  open: boolean;
  /** La ✕, Esc o tocar fuera. */
  onClose: () => void;
  /** El ancho y el relleno de computadora: `lg:w-[440px] lg:px-9 …`. */
  className?: string;
  /** Sin la ✕ (Reserva hecha no la trae; se cierra con sus botones o con Esc). */
  closeButton?: boolean;
  /** Dónde va la ✕ si no es en la esquina («¿Te recordamos tu clase?» la trae en el renglón del título). */
  closeClassName?: string;
  children: ReactNode;
};

/**
 * La ventana al centro en los dos anchos (`.modal` de linea.css y las ventanas de computadora): «Sin clases»,
 * Reserva hecha y «¿Te recordamos tu clase?» en computadora. En celular deja 24 px a los lados. Su título es
 * `AModalTitle`, que le da nombre a la ventana.
 */
export function AModal({ open, onClose, className, closeButton = true, closeClassName, children }: Props) {
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-40 bg-(--a-veil) transition-opacity duration-300 data-ending-style:opacity-0 data-starting-style:opacity-0 motion-reduce:transition-none" />
        <Dialog.Popup
          className={cn(
            'fixed inset-x-6 top-1/2 z-50 flex max-h-[88dvh] -translate-y-1/2 flex-col overflow-y-auto overscroll-contain rounded-[24px] bg-background text-[17px] leading-normal text-ink shadow-[0_16px_48px_rgb(44_44_44/0.25)] outline-none [scrollbar-width:none]',
            'transition-[opacity,scale,translate] duration-[450ms] ease-(--a-ease) data-ending-style:scale-[.96] data-ending-style:opacity-0 data-starting-style:-translate-y-[46%] data-starting-style:scale-[.96] data-starting-style:opacity-0 motion-reduce:transition-none',
            'lg:inset-x-auto lg:left-1/2 lg:-translate-x-1/2',
            className,
          )}
        >
          {closeButton ? (
            <Dialog.Close
              aria-label="Cerrar"
              className={cn(
                'absolute top-3 right-3 z-10 grid size-11 place-items-center rounded-full bg-ink text-background outline-none transition-colors duration-300 hover:bg-em focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 focus-visible:ring-offset-background motion-reduce:transition-none',
                closeClassName,
              )}
            >
              <X aria-hidden className="size-4" />
            </Dialog.Close>
          ) : null}
          {children}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export const AModalTitle = Dialog.Title;
export const AModalDescription = Dialog.Description;
