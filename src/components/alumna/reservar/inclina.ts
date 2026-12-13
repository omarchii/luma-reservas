'use client';

import { useCallback, type PointerEvent } from 'react';
import { prefersReducedMotion } from '@/lib/breakpoints';

type Caja = Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>;

const tope = (n: number) => Math.round(Math.min(1, Math.max(-1, n)) * 1000) / 1000 + 0;

/** Dónde va el dedo o el cursor sobre la pieza: de -1 a 1 en cada eje, 0 al centro. Fuera de la caja no pasa de 1. */
export function inclinacion(x: number, y: number, caja: Caja): { tx: number; ty: number } {
  if (!caja.width || !caja.height) return { tx: 0, ty: 0 };
  return { tx: tope(((x - caja.left) / caja.width - 0.5) * 2), ty: tope(((y - caja.top) / caja.height - 0.5) * 2) };
}

/**
 * Reserva hecha (D-23, punto 6): el boleto se inclina con el dedo o el cursor y la luz lo sigue. Va en la pieza con
 * `.a-inclina`: le pone `--tx` y `--ty` (de -1 a 1) y `data-vivo` mientras el dedo o el cursor está encima; al irse, la
 * regresa derecha. Con «reducir movimiento» no hace nada. En táctil, `touch-action: pan-y` deja desplazar la página.
 */
export function useInclina() {
  const onPointerMove = useCallback((e: PointerEvent<HTMLElement>) => {
    if (prefersReducedMotion()) return;
    const el = e.currentTarget;
    const { tx, ty } = inclinacion(e.clientX, e.clientY, el.getBoundingClientRect());
    el.dataset.vivo = '';
    el.style.setProperty('--tx', String(tx));
    el.style.setProperty('--ty', String(ty));
  }, []);
  const onPointerLeave = useCallback((e: PointerEvent<HTMLElement>) => {
    const el = e.currentTarget;
    delete el.dataset.vivo;
    el.style.setProperty('--tx', '0');
    el.style.setProperty('--ty', '0');
  }, []);
  return { onPointerMove, onPointerLeave };
}
