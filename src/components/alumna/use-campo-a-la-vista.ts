'use client';

import { useEffect } from 'react';
import { useTeclado } from '@/components/alumna/use-teclado';

/** Lo que queda abajo del campo donde escribe, dentro de lo que rueda (`rueda()` de mas-3e-l.js: `+ 12`). */
const AIRE = 12;

/**
 * Lleva el campo con el foco a la vista dentro de lo que rueda (`RUEDA_TECLADO`, el hijo de la hoja que lo contiene), con 12 px
 * abajo. Si lo que rueda lleva dentro algo pegado abajo (`data-rueda-fijo`, el botón de Tus datos), cuenta desde donde empieza.
 * Solo se mueve si hace falta: si el campo ya se ve entero, no.
 */
function aLaVista(el: Element | null) {
  if (!(el instanceof HTMLElement)) return;
  const hoja = el.closest<HTMLElement>('[data-teclado]');
  if (!hoja) return;
  let rueda: HTMLElement = el;
  while (rueda.parentElement && rueda.parentElement !== hoja) rueda = rueda.parentElement;
  if (rueda === el || rueda.parentElement !== hoja || rueda.scrollHeight <= rueda.clientHeight) return;
  const campo = el.closest<HTMLElement>('[data-campo]') ?? el;
  if (!rueda.contains(campo)) return;
  const fijo = rueda.querySelector<HTMLElement>('[data-rueda-fijo]');
  const caja = rueda.getBoundingClientRect();
  const alto = rueda.clientHeight - (fijo?.offsetHeight ?? 0);
  const c = campo.getBoundingClientRect();
  const arriba = c.top - caja.top;
  const abajo = c.bottom - caja.top;
  if (abajo + AIRE > alto) rueda.scrollTop += abajo + AIRE - alto;
  else if (arriba < 0) rueda.scrollTop += arriba;
}

/**
 * Con el teclado arriba, el campo donde escribe queda a la vista dentro de lo que rueda, con 12 px abajo (`rueda()` de
 * mas-3e-l.js): al subir el teclado y al pasar a otro campo. Lo usa la pantalla que va dentro de una `ASheet teclado`; sin
 * `data-teclado` en la hoja (desde 600 px, o la hoja no lo pide), no hace nada.
 */
export function useCampoALaVista(activo = true) {
  const kb = useTeclado(activo);
  useEffect(() => {
    if (kb <= 0) return;
    aLaVista(document.activeElement);
    // Al pasar a otro campo con el teclado arriba, después de lo que haya movido el navegador.
    let cuadro = 0;
    const alEnfocar = () => {
      cancelAnimationFrame(cuadro);
      cuadro = requestAnimationFrame(() => aLaVista(document.activeElement));
    };
    document.addEventListener('focusin', alEnfocar);
    return () => {
      cancelAnimationFrame(cuadro);
      document.removeEventListener('focusin', alEnfocar);
    };
  }, [kb]);
}
