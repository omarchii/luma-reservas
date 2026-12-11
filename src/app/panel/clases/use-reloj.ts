'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { SIN_LEER, alMinuto, escucharReloj, tocaReleer, type Relectura } from '@/lib/panel/clases/reloj';
import { hayConexion, loDeAtras, releerConRed, type LoDeAtras } from '@/lib/panel/releer-con-red';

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
 * `limites` (`tocaReleer`: una vez por hora, no cada rato) y, con `fallo`, cada minuto hasta que conteste. Espera al minuto
 * siguiente si hay una hoja abierta, si algo se está guardando, si se va a otro lado o si el servidor no contesta
 * (`hayConexion`); eso no cuenta como una lectura. Devuelve `ocupar`: quien guarda algo lo llama al empezar y suelta al
 * terminar (`useGuardando`).
 */
export function useReleer({ limites, leido, ahora, yendo, fallo }: { limites: readonly number[]; leido: number; ahora: Date; yendo: boolean; fallo: boolean }): () => () => void {
  const router = useRouter();
  const previo = useRef<Relectura | null>(null);
  const guardando = useRef(0);
  useEffect(() => {
    const ocupada = () => guardando.current > 0 || !navigator.onLine || document.querySelector(HOJA_ABIERTA) !== null;
    const toca = tocaReleer({ limites, leido, ahora: ahora.getTime(), previo: previo.current, fallo });
    if (!toca || yendo || ocupada()) return;
    previo.current = { ...(previo.current ?? SIN_LEER), en: toca.en }; // por ahora, solo que en este minuto ya se probó
    let vigente = true;
    void hayConexion().then((hay) => {
      if (!vigente || !hay || ocupada()) return;
      previo.current = toca;
      router.refresh();
    });
    return () => {
      vigente = false;
    };
  }, [router, limites, leido, ahora, yendo, fallo]);
  return useCallback(() => {
    guardando.current += 1;
    return () => {
      guardando.current -= 1;
    };
  }, []);
}

/**
 * Tras una respuesta que no llegó (pudo guardarse o no), vuelve a leer la pantalla para decir lo que sí quedó, en cuanto el
 * servidor conteste (`releerConRed`). Al desmontarse, ya no.
 */
export function useReleerConRed(): () => void {
  const router = useRouter();
  const dejar = useRef<() => void>(() => {});
  useEffect(() => () => dejar.current(), []);
  return useCallback(() => {
    dejar.current(); // varias marcas sin red, una sola lectura
    dejar.current = releerConRed({ leer: () => router.refresh(), win: window });
  }, [router]);
}

/**
 * Lo de atrás de una hoja (`loDeAtras`): con `quedoViejo()`, al cerrarse o quitarse la pantalla se vuelve a leer en cuanto el
 * servidor conteste, aunque la hoja ya no exista. Nunca `router.refresh()` directo: sin red, Next cambia la página entera.
 */
export function useLoDeAtras(abierta: boolean): LoDeAtras {
  const router = useRouter();
  const [atras] = useState(() => loDeAtras(() => router.refresh()));
  useEffect(() => {
    if (!abierta) return;
    atras.seAbrio();
    return atras.seFue;
  }, [abierta, atras]);
  return atras;
}
