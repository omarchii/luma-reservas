'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { alHaberInternet, alMinuto, escucharReloj, tocaReleer, type Relectura } from '@/lib/panel/clases/reloj';

const escuchar = (avisar: () => void) => escucharReloj(avisar, document);
const minutoDeAhora = () => alMinuto(Date.now());

/**
 * La hora de la pantalla, por minutos. En el HTML del servidor y al hidratar es la que mandó el servidor (los dos pintan lo
 * mismo, y «La que sigue» ya sale en su lugar); después, la del aparato. Una pestaña dormida se pone al día al volver a verla.
 */
export function useAhora(delServidor: number): Date {
  const minuto = useSyncExternalStore(escuchar, minutoDeAhora, () => alMinuto(delServidor));
  return useMemo(() => new Date(minuto), [minuto]);
}

/** Una hoja o una pregunta a la vista (la que ya se va lleva `data-closed`, Base UI). */
const HOJA_ABIERTA = '[role="dialog"]:not([data-closed]), [role="alertdialog"]:not([data-closed])';

/**
 * Vuelve a leer la pantalla (`router.refresh`, sin mover nada de lo que está a medias) cuando pasa una de las horas de
 * `limites` (`tocaReleer`: una vez por hora, no cada rato). Espera al minuto siguiente si hay una hoja abierta, si algo se
 * está guardando o si se va a otro lado; también sin internet, porque Next cambiaría la página entera por la del navegador.
 * Devuelve `ocupar`: quien guarda algo lo llama al empezar y suelta al terminar (`useGuardando`).
 */
export function useReleer({ limites, leido, ahora, yendo }: { limites: readonly number[]; leido: number; ahora: Date; yendo: boolean }): () => () => void {
  const router = useRouter();
  const previo = useRef<Relectura | null>(null);
  const guardando = useRef(0);
  useEffect(() => {
    const toca = tocaReleer({ limites, leido, ahora: ahora.getTime(), previo: previo.current });
    if (!toca || yendo || guardando.current > 0 || !navigator.onLine || document.querySelector(HOJA_ABIERTA)) return;
    previo.current = toca;
    router.refresh();
  }, [router, limites, leido, ahora, yendo]);
  return useCallback(() => {
    guardando.current += 1;
    return () => {
      guardando.current -= 1;
    };
  }, []);
}

/**
 * Tras una respuesta que no llegó (pudo guardarse o no), vuelve a leer la pantalla para decir lo que sí quedó. Sin internet
 * espera a que vuelva, como `useReleer`.
 */
export function useReleerConRed(): () => void {
  const router = useRouter();
  const dejar = useRef<() => void>(() => {});
  useEffect(() => () => dejar.current(), []);
  return useCallback(() => {
    dejar.current(); // varias marcas sin red, una sola lectura
    dejar.current = alHaberInternet(() => router.refresh(), window, navigator.onLine);
  }, [router]);
}
