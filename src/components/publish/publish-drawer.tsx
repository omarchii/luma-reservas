'use client';

import { useRef } from 'react';
import { Sheet } from '@/components/kit/sheet';
import { usePublish } from './publish-provider';
import { PublishReview, useReviewTitle } from './publish-review';

/**
 * "Vas a publicar" en computadora: hoja a la derecha, encima de la pantalla en la que estás.
 * Al cerrarse, la revisión se desmonta (el portal no se queda montado): así "¡Listo!" se borra y no vuelve a salir.
 */
export function PublishDrawer({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const title = useReviewTitle();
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
    <Sheet open={open} onOpenChange={onOpenChange} title={title} sinSalida finalFocus={finalFocus} onClickCapture={onClickCapture}>
      <PublishReview />
    </Sheet>
  );
}
