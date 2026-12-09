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

/** Donde el gesto no empieza: lo que se desliza de lado y los campos (ahí el dedo mueve el cursor o el texto). */
export const NO_EMPIEZA = '[data-desliza],input,textarea,select,[contenteditable]:not([contenteditable="false"])';

/** Las hojas y las confirmaciones (`ConfirmDialog` y «¿Salir sin guardar?» son `alertdialog`). */
export const HOJAS = '[role="dialog"],[role="alertdialog"]';

/** Hay una hoja o una confirmación a la vista: el gesto no regresa detrás de ella. Una que se queda oculta en la página no cuenta. */
function hojaAbierta() {
  return [...document.querySelectorAll<HTMLElement>(HOJAS)].some((el) =>
    typeof el.checkVisibility === 'function' ? el.checkVisibility() : el.getClientRects().length > 0,
  );
}

/**
 * En celular, deslizar de izquierda a derecha regresa (DESIGN_RULES §6). No con una hoja o una confirmación a la vista
 * ni si empieza dentro de algo que se desliza de lado (`[data-desliza]`) o de un campo. Si el navegador ya regresó con
 * su propio gesto (Safari), llega un `popstate` y no se regresa otra vez; por si llega tarde, se espera un momento y se
 * mira también que la dirección no haya cambiado.
 */
export function useRegresarDeslizando(alRegresar: () => void, { activo }: { activo: boolean }) {
  const regresar = useRef(alRegresar);
  useEffect(() => {
    regresar.current = alRegresar;
  }, [alRegresar]);
  useEffect(() => {
    if (!activo) return;
    let inicio: Punto | null = null;
    let navego = false;
    let espera = 0;
    const alTocar = (e: TouchEvent) => {
      const t = e.touches[0];
      const el = e.target instanceof Element ? e.target : null;
      const libre = e.touches.length === 1 && t && !el?.closest(NO_EMPIEZA) && !hojaAbierta();
      inicio = libre ? { x: t.clientX, y: t.clientY } : null;
      navego = false;
    };
    const alNavegar = () => {
      navego = true;
    };
    const alSoltar = (e: TouchEvent) => {
      const t = e.changedTouches[0];
      const ok = !!inicio && !!t && !navego && esDeslizarParaRegresar(inicio, { x: t.clientX, y: t.clientY });
      inicio = null;
      if (!ok) return;
      const desde = location.href;
      window.clearTimeout(espera);
      espera = window.setTimeout(() => {
        if (!navego && location.href === desde) regresar.current();
      }, 120);
    };
    const alCancelar = () => {
      inicio = null;
    };
    window.addEventListener('touchstart', alTocar, { passive: true });
    window.addEventListener('touchend', alSoltar, { passive: true });
    window.addEventListener('touchcancel', alCancelar, { passive: true });
    window.addEventListener('popstate', alNavegar);
    return () => {
      window.clearTimeout(espera);
      window.removeEventListener('touchstart', alTocar);
      window.removeEventListener('touchend', alSoltar);
      window.removeEventListener('touchcancel', alCancelar);
      window.removeEventListener('popstate', alNavegar);
    };
  }, [activo]);
}
