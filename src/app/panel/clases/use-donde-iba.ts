'use client';

import { useCallback, useLayoutEffect, useRef } from 'react';

const DIA = '[data-vista="dia"]';
/** En el cuadro que sigue, antes de pintarse: «dónde estás» ya entró o ya se fue, y no corre lo de abajo después. */
const irA = (top: number) => void requestAnimationFrame(() => window.scrollTo({ top, behavior: 'instant' }));

/**
 * Donde la clase toma el lugar del día (celular; a 1024 con el menú abierto), las dos viven en la misma página y las ligas no
 * la mueven (`scroll: false`): la clase abre desde arriba y, al cerrarla (la ✕, el gesto o Atrás), el día regresa a donde
 * estaba; si se llegó directo a la clase, desde arriba. Con las dos columnas a la vista no se mueve nada.
 * `clase`: la que se ve, o `null`. Devuelve con qué recordar el lugar del día, justo antes de abrir una desde él.
 */
export function useDondeIba(clase: string | null): () => void {
  const iba = useRef(0);
  const enSuLugar = useRef(false);
  const antes = useRef<string | null | undefined>(undefined);
  useLayoutEffect(() => {
    if (antes.current === clase) return;
    const alEntrar = antes.current === undefined;
    antes.current = clase;
    if (clase !== null) {
      enSuLugar.current = document.querySelector(DIA)?.getClientRects().length === 0;
      if (enSuLugar.current && !alEntrar) irA(0);
    } else {
      if (enSuLugar.current) irA(iba.current);
      enSuLugar.current = false;
      iba.current = 0;
    }
  }, [clase]);
  return useCallback(() => {
    iba.current = window.scrollY;
  }, []);
}
