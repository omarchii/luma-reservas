'use client';

import { Dialog } from '@base-ui/react/dialog';
import { X } from 'lucide-react';
import { useRef } from 'react';
import { PublishReview, useReviewTitle } from './publish-review';

/**
 * "Vas a publicar" en computadora: panel a la derecha, encima de la pantalla en la que estás.
 * Al cerrarse, la revisión se desmonta (el portal no se queda montado): así "¡Listo!" se borra y no vuelve a salir.
 */
export function PublishDrawer({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const title = useReviewTitle();
  const heading = useRef<HTMLHeadingElement>(null);
  // Se cerró porque un enlace de adentro lleva a otra pantalla: el foco no regresa al botón de la cabecera.
  const navigated = useRef(false);
  const onClickCapture = (e: React.MouseEvent) => {
    // Un enlace interno cierra el panel aunque lleve a la pantalla donde ya estás ("Volver al inicio" desde Inicio).
    if ((e.target as Element).closest('a[href^="/"]')) {
      navigated.current = true;
      onOpenChange(false);
    }
  };
  const finalFocus = () => {
    const back = !navigated.current;
    navigated.current = false;
    return back;
  };
  return (
    <Dialog.Root open={open} onOpenChange={(next) => onOpenChange(next)}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-40 bg-foreground/40" />
        <Dialog.Popup
          className="fixed inset-y-0 right-0 z-50 flex w-[min(36rem,100%)] flex-col border-l border-border bg-background shadow-2xl outline-none"
          initialFocus={heading}
          finalFocus={finalFocus}
          onClickCapture={onClickCapture}
        >
          <div className="flex items-start gap-3 border-b border-border px-6 py-5">
            <Dialog.Title ref={heading} tabIndex={-1} className="flex-1 font-heading text-3xl outline-none">{title}</Dialog.Title>
            <Dialog.Close aria-label="Cerrar" className="flex size-12 shrink-0 items-center justify-center rounded-full bg-muted hover:bg-secondary">
              <X className="size-5" aria-hidden />
            </Dialog.Close>
          </div>
          <div className="flex-1 overflow-y-auto px-6 py-5">
            <PublishReview />
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
