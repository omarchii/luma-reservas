'use client';

import { useEffect, useSyncExternalStore } from 'react';
import type { OfertaVista } from '@/lib/alumna/espera';
import { segundosRestantes } from '@/lib/alumna/espera-textos';
import { cn } from '@/lib/utils';
import { useHoraServidor } from './reloj';

/*
 * El punto de «Mis clases» (4c, `e-pto-*` de mas-3e-e.css; pedido del usuario el 2026-12-11): el aviso chico del lugar
 * liberado, al irse, se encoge hacia «Mis clases» y ahí queda un punto mientras la oferta siga en pie. Se quita al tomar el
 * lugar, soltarlo o vencer. La campana sigue con su punto.
 *
 * Aquí vive lo que comparten las tres piezas: el aviso que flota (`OfertaFlota`), la lista de sus ofertas en pie
 * (`PuntoOfertas`, en el layout) y el punto mismo (`PuntoMisClases`, en la barra de abajo y en el menú de computadora).
 */

/** Una oferta concreta: la misma fila puede recibir otra si vuelve a esperar (G18). */
export const claveOferta = (o: OfertaVista) => `${o.entryId}:${o.oferta.expiresAt}`;

/** Las ofertas que el aviso que flota ya enseñó en esta visita (por si no hay dónde guardarlo). */
const avisadas = new Set<string>();

/** ¿El aviso que flota ya la enseñó en esta visita? (`sessionStorage`, como la ✕). */
export function fueAvisada(clave: string): boolean {
  if (avisadas.has(clave)) return true;
  try {
    return window.sessionStorage.getItem(`luma-oferta-avisada:${clave}`) === '1';
  } catch {
    return false;
  }
}

export function recordarAvisada(clave: string) {
  avisadas.add(clave);
  try {
    window.sessionStorage.setItem(`luma-oferta-avisada:${clave}`, '1');
  } catch {
    // Sin dónde guardarlo, queda en `avisadas` hasta recargar.
  }
}

/** ¿Va el punto? Con alguna oferta en pie que el aviso ya enseñó, y no mientras el aviso está a la vista. */
export function hayPunto(claves: readonly string[], flotando: boolean, avisada: (clave: string) => boolean): boolean {
  return !flotando && claves.some(avisada);
}

/**
 * Lo que se avisa al empezar el viaje: la barra de abajo que se esconde al bajar regresa para recibir el punto (la barra
 * lo escucha; después se esconde como siempre).
 */
export const PUNTO_LLEGA = 'luma-punto-llega';

type Estado = { visible: boolean; anima: boolean };
const SERVIDOR: Estado = { visible: false, anima: false };
let estado: Estado = SERVIDOR;
let vivas: readonly string[] = [];
let flotando = 0;
const alCambiar = new Set<() => void>();
const suscribir = (f: () => void) => {
  alCambiar.add(f);
  return () => {
    alCambiar.delete(f);
  };
};

/** `llega`: el punto nace porque el aviso acaba de llegar a él (se anima); si no, solo aparece o se quita. */
function recalcular(llega = false) {
  const visible = hayPunto(vivas, flotando > 0, fueAvisada);
  if (visible === estado.visible && !llega) return;
  estado = { visible, anima: visible && (llega || (estado.visible && estado.anima)) };
  for (const f of alCambiar) f();
}

/**
 * El aviso que flota está a la vista: el punto espera. Devuelve con qué soltarlo (una sola vez): con `llega`, el viaje
 * empezó y el punto nace cuando el aviso llega (150 ms, 200 ms después); sin él, el punto solo aparece.
 */
export function tomarFlota(): (llega?: boolean) => void {
  flotando += 1;
  recalcular();
  let suelto = false;
  return (llega = false) => {
    if (suelto) return;
    suelto = true;
    flotando -= 1;
    recalcular(llega);
  };
}

/** El punto que se ve ahora (el de la barra en celular y tableta; el del menú en computadora), o null. */
export function puntoALaVista(): HTMLElement | null {
  return [...document.querySelectorAll<HTMLElement>('[data-punto-mis-clases]')].find((p) => p.checkVisibility()) ?? null;
}

/**
 * Sus ofertas en pie, para el punto: las del layout (se vuelven a leer al tomar o soltar un lugar, con `refresh()`), sin
 * las que ya pasaron de su hora. No pinta nada.
 */
export function PuntoOfertas({ ofertas, ahora }: { ofertas: OfertaVista[]; ahora: string }) {
  const servidor = useHoraServidor(ahora, ofertas.length > 0);
  const claves = ofertas
    .filter((o) => segundosRestantes(o.oferta.expiresAt, servidor) > 0)
    .map(claveOferta)
    .join(' ');
  useEffect(() => {
    vivas = claves ? claves.split(' ') : [];
    recalcular();
  }, [claves]);
  useEffect(
    () => () => {
      vivas = [];
      recalcular();
    },
    [],
  );
  return null;
}

/**
 * El punto (`.nb.pt.ge-pt`): 8 px en tierra con un aro claro de 3 px, para que no se confunda con el de la campana, que
 * sigue liso. `barra`: arriba a la derecha del ícono de «Mis clases» (9 de arriba, 8 a la derecha del centro); quien lo
 * contiene va `relative`. `menu`: al final del renglón «Mis clases» (6 antes de la orilla) y, con el menú angosto (menos de
 * 1200), arriba a la derecha del ícono (8 de arriba, 6 del centro). Siempre está puesto, para medir hacia dónde viaja el
 * aviso; sin oferta, no se ve.
 */
export function PuntoMisClases({ donde }: { donde: 'barra' | 'menu' }) {
  const { visible, anima } = useSyncExternalStore(
    suscribir,
    () => estado,
    () => SERVIDOR,
  );
  return (
    <span
      data-punto-mis-clases
      role={visible ? 'img' : undefined}
      aria-label={visible ? 'Te espera un lugar' : undefined}
      aria-hidden={visible ? undefined : true}
      className={cn(
        'pointer-events-none size-2 shrink-0 rounded-full bg-em shadow-[0_0_0_3px_rgb(178_102_90/0.24)]',
        donde === 'barra' ? 'absolute top-[9px] left-[calc(50%+8px)]' : 'mr-1.5 ml-auto max-[1200px]:absolute max-[1200px]:top-2 max-[1200px]:left-[calc(50%+6px)] max-[1200px]:m-0',
        !visible && 'opacity-0',
        visible && anima && 'motion-safe:animate-[a-punto-nace_0.15s_ease-out_0.2s_both]',
      )}
    />
  );
}
