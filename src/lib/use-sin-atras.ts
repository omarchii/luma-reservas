'use client';

import { useEffect } from 'react';

/**
 * Mientras `activo`, Atrás (el botón, el gesto del aparato o la tecla) no saca de la página: para lo que no tiene salida
 * mientras trabaja («Bajar todo»). Pone un paso de más en el historial, igual al de ahora; si Atrás lo quita, se vuelve a él
 * hacia adelante (ponerlo otra vez sin un toque no sirve: el navegador se lo salta). Al terminar se quita. Nadie más se
 * entera: ni Next ni la pila de la ✕ ven estos `popstate`.
 */
export function useSinAtras(activo: boolean) {
  useEffect(() => {
    if (!activo) return;
    const h = window.history;
    const aqui = window.location.href;
    // Con el estado que dejó Next: así lo toma por suyo y no vuelve a pintar nada.
    h.pushState(h.state, '', aqui);
    let enElDeMas = true;
    const alMoverse = (e: PopStateEvent) => {
      e.stopImmediatePropagation();
      const loQuitaron = enElDeMas || window.location.href !== aqui;
      enElDeMas = !loQuitaron;
      if (loQuitaron) h.forward();
    };
    window.addEventListener('popstate', alMoverse, true);
    return () => {
      window.removeEventListener('popstate', alMoverse, true);
      if (!enElDeMas || window.location.href !== aqui) return;
      window.addEventListener('popstate', (e) => e.stopImmediatePropagation(), { capture: true, once: true });
      h.back();
    };
  }, [activo]);
}
