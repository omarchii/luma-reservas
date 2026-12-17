'use client';

import { Dialog } from '@base-ui/react/dialog';
import { X } from 'lucide-react';
import type { ReactNode, RefObject } from 'react';
import { CERRAR_CIRCULO } from '@/components/alumna/cerrar-circulo';
import { VELO } from '@/components/alumna/velo';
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
  /** En celular ocupa toda la pantalla, sin orillas (la meta lograda); en computadora sigue al centro. */
  full?: boolean;
  /** A dónde va el foco al abrir (por omisión, al primer botón). La meta lo pone en su título: sin aro en «Seguir». */
  initialFocus?: RefObject<HTMLElement | null>;
  children: ReactNode;
};

/**
 * La ventana al centro en los dos anchos (`.modal` de linea.css y las ventanas de computadora): «Sin clases»,
 * Reserva hecha y «¿Te recordamos tu clase?» en computadora. En celular deja 24 px a los lados. Su título es
 * `AModalTitle`, que le da nombre a la ventana.
 */
export function AModal({ open, onClose, className, closeButton = true, closeClassName, full = false, initialFocus, children }: Props) {
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className={VELO} />
        <Dialog.Popup
          initialFocus={initialFocus}
          // En monitor grande, su zoom (×1.15 como la letra, crítica 1, PC3): los topes de alto se dividen entre él.
          data-a-ventana=""
          className={cn(
            'fixed z-50 flex flex-col overflow-y-auto overscroll-contain bg-background text-(length:--a-l-txt) leading-normal text-ink outline-none [scrollbar-width:none]',
            'transition-[opacity,scale,translate] duration-[450ms] ease-(--a-ease) data-ending-style:scale-[.96] data-ending-style:opacity-0 data-starting-style:scale-[.96] data-starting-style:opacity-0 motion-reduce:transition-none',
            // Bajo 1024 (D-58): la de pantalla completa sigue a todo lo ancho con su contenido en la columna de 560;
            // la chica, con tope de 512 al centro. El relleno va con el 100 % de lo que la contiene, no con `100vw`: una
            // barra de desplazamiento clásica no encoge la columna.
            full
              ? 'inset-0 max-lg:px-[max(0px,calc((100%-560px)/2))] lg:inset-auto lg:top-1/2 lg:max-h-[calc(88dvh/var(--gv,1))] lg:-translate-y-1/2 lg:rounded-[24px] lg:shadow-[0_16px_48px_rgb(44_44_44/0.25)] lg:data-starting-style:-translate-y-[46%]'
              : 'inset-x-6 top-1/2 max-lg:mx-auto max-lg:max-w-[512px] max-h-[calc(88dvh/var(--gv,1))] -translate-y-1/2 rounded-[24px] shadow-[0_16px_48px_rgb(44_44_44/0.25)] data-starting-style:-translate-y-[46%]',
            'lg:inset-x-auto lg:left-1/2 lg:-translate-x-1/2',
            className,
          )}
        >
          {closeButton ? (
            <Dialog.Close
              aria-label="Cerrar"
              className={cn(
                CERRAR_CIRCULO,
                'absolute top-3 right-3 z-10 size-11',
                // En tableta la de pantalla completa la lleva dentro de la columna de 560, a 12 de su orilla (D-60).
                full && 'min-[600px]:max-lg:right-[calc(50%-280px+12px)]',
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
