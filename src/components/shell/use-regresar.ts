'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef } from 'react';
import { pedirSalir } from '@/components/kit/guardar';
import { madreDe } from '@/lib/panel/donde-estas';
import { ESPERA_MS, PILA_KEY, apilar, atrasRecorreVistas, empiezaDeCero, esLaAnterior, hayAnterior, iniciarPila, leerPila, reemplazar, salirDeLaPantalla } from '@/lib/panel/regresar';
import { useHijaEnPantalla } from './hija-abierta';

function leer() {
  try {
    return leerPila(sessionStorage.getItem(PILA_KEY));
  } catch {
    return [];
  }
}
function guardar(pila: string[]) {
  try {
    sessionStorage.setItem(PILA_KEY, JSON.stringify(pila));
  } catch {
    // Sin sessionStorage: la ✕ va a la madre.
  }
}

/** Solo el primer montaje del armazón en este documento puede heredar la pila (recarga, Atrás/Adelante). */
let documentoNuevo = true;

/** Cómo se llegó a la pantalla que sigue (Next escribe el historial justo antes de que cambie `usePathname`); Atrás y Adelante, `null`. */
let llegada: 'push' | 'replace' | null = null;
/** La dirección de la pantalla que se ve: si la del navegador ya es otra, la persona va de salida. */
let aLaVista = '';
/** `useTerminarEn`, o la ✕ de una parte de Reportes, regresa: lo pidió, o ya llegó al historial pero su pantalla sigue cargando. Otro toque a la ✕ se la saltaría. `pisado`: mientras cargaba se pidió otra vista de la de antes, que sigue ahí. */
let regreso: 'pedido' | 'cargando' | 'pisado' | null = null;
/** Lo que falta al llegar de regreso (cambiar el `?`): antes de que la pantalla esté puesta, Next recargaría el documento entero. */
let alLlegar: (() => void) | null = null;

let escuchando = false;
/** Como `rastro.tsx` de la alumna: cada cambio de pantalla de Next pasa por `pushState` o `replaceState`; Atrás y Adelante, por `popstate`. */
function escuchar() {
  if (escuchando) return;
  escuchando = true;
  const h = window.history;
  for (const metodo of ['pushState', 'replaceState'] as const) {
    const original = h[metodo];
    h[metodo] = function (this: History, ...args: Parameters<History['pushState']>) {
      const antes = window.location.pathname;
      original.apply(this, args);
      // La misma pantalla (Next la vuelve a escribir al pintar; un filtro cambia su `?`) no dice nada.
      if (window.location.pathname === antes) return;
      if (metodo === 'pushState') soltarRegreso(); // se quedó en otra: a la que se regresaba ya no llega
      // Una liga que de inmediato lleva a otra pantalla sigue siendo una entrada más.
      if (metodo === 'pushState') llegada = 'push';
      else llegada ??= 'replace';
    };
  }
  window.addEventListener('popstate', () => {
    llegada = null;
    soltarRegreso(); // este es otro: Atrás o Adelante de la persona
  });
}
function soltarRegreso() {
  if (regreso !== 'cargando' && regreso !== 'pisado') return;
  regreso = null;
  alLlegar = null;
}

/** Quien cambia el `?` de una pantalla donde Atrás recorre sus vistas (`atrasRecorreVistas`) avisa aquí: si la ✕ ya iba de salida, otro toque vuelve a sacar. */
export function pisarRegreso() {
  if (regreso === 'cargando') regreso = 'pisado';
}

/** Lleva la pila de la pestaña; va una vez, en el armazón. Entrar con un enlace o escribiendo la dirección la empieza de cero; recargar no. */
export function usePilaDeRutas() {
  const pathname = usePathname();
  const primera = useRef(true);
  useEffect(() => {
    escuchar();
    const reemplazo = llegada === 'replace';
    llegada = null;
    regreso = null;
    aLaVista = window.location.pathname;
    const tipo = (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.type;
    const deCero = empiezaDeCero({ primeraDelMontaje: primera.current, primeraDelDocumento: documentoNuevo, tipo });
    if (primera.current) documentoNuevo = false;
    primera.current = false;
    guardar(deCero ? iniciarPila(pathname) : reemplazo ? reemplazar(leer(), pathname) : apilar(leer(), pathname));
    const falta = alLlegar;
    alLlegar = null;
    falta?.();
  }, [pathname]);
}

/** La ✕ y el gesto: con cambios sin guardar, la hoja «¿Salir sin guardar?» de `PreguntaAlSalir`; si no, a la pantalla anterior o a la madre. Con una hija abierta dentro de una pantalla del menú, la cierran sin salir de la pantalla. */
export function useRegresar() {
  const router = useRouter();
  const pathname = usePathname();
  const hija = useHijaEnPantalla();
  return useCallback(() => {
    if (regreso === 'pisado') {
      // La dirección ya es la de la pantalla a donde iba: volverla a poner suelta lo que se pidió después.
      regreso = 'cargando';
      window.history.replaceState(null, '', window.location.href);
      return;
    }
    if (regreso) return;
    const salir = () => {
      if (hija) hija.alCerrar();
      else if (!hayAnterior(leer())) router.push(madreDe(pathname));
      else if (!atrasRecorreVistas(pathname)) router.back();
      else {
        regreso = 'pedido';
        salirDeLaPantalla({
          ventana: window,
          atras: () => router.back(),
          // Después de los demás que oyen este `popstate`: el de `escuchar` lo tomaría por otro de la persona.
          alLlegar: () => void setTimeout(() => (regreso = window.location.pathname === aLaVista ? null : 'cargando')),
          siNoHay: () => {
            regreso = null;
            router.push(madreDe(pathname));
          },
        });
      }
    };
    if (!pedirSalir(salir)) salir();
  }, [router, pathname, hija]);
}

/**
 * Una pantalla que terminó (guardar, crear, quitar) va a `destino` y no se queda detrás: Atrás no regresa a ella. Si se vino
 * de esa misma pantalla, se regresa a ella como estaba y solo se cambia su `?`, para no dejarla dos veces seguidas (la ✕
 * parecería muerta); si no, `router.replace`. `yaEsta`: con ese `?` la pantalla ya está donde debe y no se le cambia nada.
 * Si la persona ya tocó Atrás y la otra pantalla va en camino, no hace nada: se queda en la que pidió.
 */
export function useTerminarEn() {
  const router = useRouter();
  return useCallback(
    (destino: string, yaEsta: (q: URLSearchParams) => boolean = () => false) => {
      if (window.location.pathname !== aLaVista) return;
      const url = new URL(destino, window.location.href);
      if (!esLaAnterior(leer(), url.pathname)) return router.replace(destino);
      const llegar = () => {
        window.removeEventListener('popstate', llegar);
        window.clearTimeout(espera);
        // React puede pintar la otra pantalla dentro del mismo `popstate`, antes de llegar aquí.
        const puesta = window.location.pathname === aLaVista;
        regreso = puesta ? null : 'cargando';
        // El navegador traía otra cosa detrás: se llega igual.
        if (window.location.pathname !== url.pathname) return router.replace(destino);
        if (window.location.search === url.search || yaEsta(new URLSearchParams(window.location.search))) return;
        const cambiar = () => {
          if (window.location.pathname === url.pathname) window.history.replaceState(null, '', destino);
        };
        if (puesta) cambiar();
        else alLlegar = cambiar;
      };
      const espera = window.setTimeout(llegar, ESPERA_MS);
      window.addEventListener('popstate', llegar);
      regreso = 'pedido';
      router.back();
    },
    [router],
  );
}
