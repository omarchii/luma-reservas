'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { useHojaAbierta } from '@/components/panel/hoja-d33';

/*
 * Lo que comparten los pasos de las hojas que venden dentro de una hoja abierta (la 9, la 13 y la 14). Lo usa «Vender y
 * reservar» (14); «Alumna nueva» (9) y «Llegó sin reserva» (13) traen la misma lógica escrita adentro (se pueden pasar aquí
 * al juntar).
 */

/**
 * La red se cayó al guardar (o el servidor tronó) y no se sabe qué quedó: al cerrar la hoja, o al salir de estos pasos
 * (dentro de reservar, «Regresar»), se vuelve a leer la pantalla (`router.refresh()`). Si la falla llega con la hoja ya
 * cerrada o los pasos ya quitados, de una vez. `quedoEnDuda` lo marca; `seSupo` lo quita (bien, o «ya había quedado»: la
 * acción ya volvió a leer).
 */
export function useEnDuda() {
  const router = useRouter();
  const abierta = useHojaAbierta();
  const sigueAbierta = useRef(abierta);
  const montada = useRef(false);
  const enDuda = useRef(false);
  useLayoutEffect(() => {
    sigueAbierta.current = abierta;
  }, [abierta]);
  useEffect(() => {
    montada.current = true;
    return () => {
      montada.current = false;
      if (enDuda.current) {
        enDuda.current = false;
        router.refresh();
      }
    };
  }, [router]);
  useEffect(() => {
    if (!abierta && enDuda.current) {
      enDuda.current = false;
      router.refresh();
    }
  }, [abierta, router]);
  return {
    quedoEnDuda: () => {
      if (montada.current && sigueAbierta.current) enDuda.current = true;
      else router.refresh();
    },
    seSupo: () => {
      enDuda.current = false;
    },
  };
}

/**
 * Al cambiar de paso, el botón que se tocó desaparece: el foco va al título de la hoja (el de la `Sheet`, `tabIndex=-1`), que
 * ya dice el paso nuevo. Al montar, no (ahí lo pone la `Sheet`, o `PasosReservar`). Devuelve la referencia para la caja del paso.
 */
export function useFocoAlTitulo(paso: string) {
  const caja = useRef<HTMLDivElement>(null);
  const antes = useRef(paso);
  useEffect(() => {
    if (antes.current === paso) return;
    antes.current = paso;
    caja.current?.closest('[role="dialog"]')?.querySelector<HTMLElement>('h2[tabindex]')?.focus({ preventScroll: true });
  }, [paso]);
  return caja;
}
