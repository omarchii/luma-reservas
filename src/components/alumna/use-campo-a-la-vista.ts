'use client';

import { useEffect } from 'react';
import { useTeclado } from '@/components/alumna/use-teclado';

/** Lo que queda abajo del campo donde escribe, dentro de lo que rueda (`rueda()` de mas-3e-l.js: `+ 12`). */
const AIRE = 12;

/** Lo que rueda (`RUEDA_TECLADO`): el hijo de la hoja con el teclado (`data-teclado`) que contiene a `el`. */
function ruedaDe(el: HTMLElement): HTMLElement | null {
  const hoja = el.closest<HTMLElement>('[data-teclado]');
  if (!hoja || el === hoja) return null;
  let rueda = el;
  while (rueda.parentElement && rueda.parentElement !== hoja) rueda = rueda.parentElement;
  return rueda.parentElement === hoja ? rueda : null;
}

/** Se ve (no está escondido): tiene caja. */
const seVe = (el: Element) => el.getClientRects().length > 0;

/**
 * Lleva el campo con el foco a la vista dentro de lo que rueda, con 12 px abajo. Si lo que rueda lleva dentro algo pegado
 * abajo (`data-rueda-fijo`, el botón de Tus datos), cuenta desde donde empieza; si el foco está ahí, no mueve nada. El fondo
 * del campo llega hasta su aviso (`aria-describedby`, el de «Cuéntanos cuál» de Conócete, que no va en `data-campo`); si el
 * campo es más alto que lo que se ve (Tu celular con la lista de países en su lugar), cuenta solo lo que tiene el foco.
 * Solo se mueve si hace falta: si ya se ve entero, no.
 */
function aLaVista(el: Element | null) {
  if (!(el instanceof HTMLElement)) return;
  const rueda = ruedaDe(el);
  if (!rueda || rueda === el || rueda.scrollHeight <= rueda.clientHeight) return;
  const fijo = rueda.querySelector<HTMLElement>('[data-rueda-fijo]');
  if (fijo?.contains(el)) return;
  const alto = rueda.clientHeight - (fijo && seVe(fijo) ? fijo.offsetHeight : 0);
  const caja = rueda.getBoundingClientRect();
  const campo = el.closest<HTMLElement>('[data-campo]');
  let { top, bottom } = (campo && rueda.contains(campo) ? campo : el).getBoundingClientRect();
  if (bottom - top > alto) ({ top, bottom } = el.getBoundingClientRect());
  for (const id of (el.getAttribute('aria-describedby') ?? '').split(/\s+/)) {
    const aviso = id ? document.getElementById(id) : null;
    if (!aviso || !rueda.contains(aviso) || !seVe(aviso)) continue;
    const r = aviso.getBoundingClientRect();
    if (r.bottom - top <= alto) bottom = Math.max(bottom, r.bottom);
  }
  const arriba = top - caja.top;
  const abajo = bottom - caja.top;
  if (abajo + AIRE > alto) rueda.scrollTop += abajo + AIRE - alto;
  else if (arriba < 0) rueda.scrollTop += arriba;
}

/**
 * Lo que va pegado abajo de lo que rueda (`data-rueda-fijo`) le pasa su alto (`--a-fijo`, con el aviso de «sin internet» si
 * sale): lo usa de `scroll-margin-bottom` todo lo de fuera de ese bloque, para que lo que el navegador lleva a la vista (el
 * campo al enfocarlo, la lista de meses) no quede detrás del botón. Devuelve con qué se quita.
 */
function altoDelFijo(): () => void {
  const pares: [HTMLElement, HTMLElement][] = [];
  for (const fijo of document.querySelectorAll<HTMLElement>('[data-teclado] [data-rueda-fijo]')) {
    const rueda = ruedaDe(fijo);
    if (rueda) pares.push([rueda, fijo]);
  }
  const mide = () => pares.forEach(([rueda, fijo]) => rueda.style.setProperty('--a-fijo', `${fijo.offsetHeight}px`));
  mide();
  const ro = new ResizeObserver(mide);
  pares.forEach(([, fijo]) => ro.observe(fijo));
  return () => {
    ro.disconnect();
    pares.forEach(([rueda]) => rueda.style.removeProperty('--a-fijo'));
  };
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
    const quitaFijo = altoDelFijo();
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
      quitaFijo();
    };
  }, [kb]);
}
