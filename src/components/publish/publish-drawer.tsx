'use client';

import { Dialog } from '@base-ui/react/dialog';
import { X } from 'lucide-react';
import { useRef } from 'react';
import { usePublish } from './publish-provider';
import { PublishReview, useReviewTitle } from './publish-review';

/**
 * "Vas a publicar" en computadora: panel a la derecha, encima de la pantalla en la que estás.
 * Al cerrarse, la revisión se desmonta (el portal no se queda montado): así "¡Listo!" se borra y no vuelve a salir.
 */
export function PublishDrawer({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const title = useReviewTitle();
  const heading = useRef<HTMLHeadingElement>(null);
  const { reviewOpener } = usePublish();
  // Se cerró porque un enlace de adentro lleva a otra pantalla: el foco no regresa (esa pantalla lo pone donde va).
  const leftScreen = useRef(false);
  const onClickCapture = (e: React.MouseEvent) => {
    // Un enlace interno cierra el panel aunque lleve a la pantalla donde ya estás ("Volver al inicio" desde Inicio).
    const link = (e.target as Element).closest<HTMLAnchorElement>('a[href^="/"]');
    if (link) {
      leftScreen.current = link.pathname !== window.location.pathname;
      onOpenChange(false);
    }
  };
  // Al cerrar, el foco vuelve a lo que abrió el panel (el botón de la cabecera o el de la tarjeta de Inicio).
  const finalFocus = () => {
    const away = leftScreen.current;
    leftScreen.current = false;
    if (away) return false;
    const opener = reviewOpener.current;
    if (opener?.isConnected && opener.checkVisibility()) return opener;
    // El botón ya no está o no se ve (la tarjeta se fue al publicar): el foco va al título de la pantalla.
    const heading = document.querySelector<HTMLElement>('main h1');
    if (!heading) return true;
    if (!heading.hasAttribute('tabindex')) heading.setAttribute('tabindex', '-1');
    return heading;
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
