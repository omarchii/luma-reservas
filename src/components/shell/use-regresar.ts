'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef } from 'react';
import { pedirSalir } from '@/components/kit/guardar';
import { madreDe } from '@/lib/panel/donde-estas';
import { PILA_KEY, apilar, empiezaDeCero, hayAnterior, iniciarPila, leerPila } from '@/lib/panel/regresar';
import { useSaveBarSlot } from './save-bar-context';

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

/** Lleva la pila de la pestaña; va una vez, en el armazón. Entrar con un enlace o escribiendo la dirección la empieza de cero; recargar no. */
export function usePilaDeRutas() {
  const pathname = usePathname();
  const primera = useRef(true);
  useEffect(() => {
    const tipo = (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.type;
    const deCero = empiezaDeCero({ primeraDelMontaje: primera.current, primeraDelDocumento: documentoNuevo, tipo });
    if (primera.current) documentoNuevo = false;
    primera.current = false;
    guardar(deCero ? iniciarPila(pathname) : apilar(leer(), pathname));
  }, [pathname]);
}

/** La ✕ y el gesto: con cambios sin guardar, preguntan (la barra de hoy avisa; con `PreguntaAlSalir`, su hoja «¿Salir sin guardar?»); si no, a la pantalla anterior o a la madre. */
export function useRegresar() {
  const router = useRouter();
  const pathname = usePathname();
  const { state, bump } = useSaveBarSlot();
  const sucio = !!state?.dirty;
  return useCallback(() => {
    if (sucio) {
      bump();
      return;
    }
    const salir = () => {
      if (hayAnterior(leer())) router.back();
      else router.push(madreDe(pathname));
    };
    if (!pedirSalir(salir)) salir();
  }, [sucio, bump, router, pathname]);
}
