'use client';

import { useEffect, useRef } from 'react';

export const ORILLA = 24;
export const DISTANCIA = 72;

type Punto = { x: number; y: number };

/** Desde la orilla izquierda (24 px), a la derecha al menos 72 px y el doble de lado que de alto. */
export function esDeslizarParaRegresar(inicio: Punto, fin: Punto): boolean {
  if (inicio.x > ORILLA) return false;
  const dx = fin.x - inicio.x;
  return dx >= DISTANCIA && dx > Math.abs(fin.y - inicio.y) * 2;
}

/**
 * En celular, deslizar de izquierda a derecha regresa (DESIGN_RULES §6). No con una hoja abierta (`[role="dialog"]`)
 * ni dentro de algo que se desliza de lado (`[data-desliza]`). Si el navegador ya regresó con su propio gesto
 * (Safari), la dirección cambió y no se regresa otra vez.
 */
export function useRegresarDeslizando(alRegresar: () => void, { activo }: { activo: boolean }) {
  const regresar = useRef(alRegresar);
  useEffect(() => {
    regresar.current = alRegresar;
  }, [alRegresar]);
  useEffect(() => {
    if (!activo) return;
    let inicio: Punto | null = null;
    const alTocar = (e: TouchEvent) => {
      const t = e.touches[0];
      const el = e.target instanceof Element ? e.target : null;
      const libre = e.touches.length === 1 && t && !el?.closest('[data-desliza]') && !document.querySelector('[role="dialog"]');
      inicio = libre ? { x: t.clientX, y: t.clientY } : null;
    };
    const alSoltar = (e: TouchEvent) => {
      const t = e.changedTouches[0];
      const ok = !!inicio && !!t && esDeslizarParaRegresar(inicio, { x: t.clientX, y: t.clientY });
      inicio = null;
      if (!ok) return;
      const desde = location.href;
      window.setTimeout(() => {
        if (location.href === desde) regresar.current();
      }, 120);
    };
    const alCancelar = () => {
      inicio = null;
    };
    window.addEventListener('touchstart', alTocar, { passive: true });
    window.addEventListener('touchend', alSoltar, { passive: true });
    window.addEventListener('touchcancel', alCancelar, { passive: true });
    return () => {
      window.removeEventListener('touchstart', alTocar);
      window.removeEventListener('touchend', alSoltar);
      window.removeEventListener('touchcancel', alCancelar);
    };
  }, [activo]);
}
