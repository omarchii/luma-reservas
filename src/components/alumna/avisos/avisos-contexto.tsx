'use client';

import { usePathname } from 'next/navigation';
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { avisosNuevosAction } from '@/app/alumna/_acciones/avisos';
import { setBadge } from '@/components/alumna/avisos/push-cliente';

type Ctx = { unread: number; setUnread: (n: number) => void };
const AvisosCtx = createContext<Ctx>({ unread: 0, setUnread: () => undefined });

/**
 * El número de la campana. Arranca con el que lee el layout; al abrir la bandeja baja a 0 sin recargar. El layout **no**
 * se vuelve a pedir al navegar entre páginas que lo comparten, así que el número se pide otra vez al cambiar de página y
 * al volver a la app (un aviso que llegó con la app abierta prende el punto), y el del ícono (`setBadge`) se pone igual.
 */
export function AvisosProvider({ unread, children }: { unread: number; children: React.ReactNode }) {
  const [n, setN] = useState(unread);
  const [visto, setVisto] = useState(unread);
  // Si el layout se vuelve a pintar (router.refresh, una acción que revalida), trae el número del servidor.
  if (visto !== unread) {
    setVisto(unread);
    setN(unread);
  }
  const pathname = usePathname();
  const primera = useRef(true);
  // Una lectura a la vez; las de «al volver a la app», como mucho una cada 30 s (cambiar de pestaña muchas veces no
  // llena de peticiones la fila de acciones). Las de cambio de página no esperan.
  const enCurso = useRef(false);
  const ultimaAlVolver = useRef(0);
  useEffect(() => {
    let vivo = true;
    const pedir = () => {
      if (enCurso.current) return;
      enCurso.current = true;
      void avisosNuevosAction()
        .then((r) => {
          if (!vivo || !r.ok) return;
          setN(r.data);
          setBadge(r.data);
        })
        .catch(() => undefined)
        .finally(() => {
          enCurso.current = false;
        });
    };
    // En la primera pintura el número ya viene del layout. Después, cada cambio de página lo pide. Va después de la
    // bandeja de la página nueva (los efectos de los hijos corren antes y las acciones van en fila): llega ya marcado.
    if (primera.current) primera.current = false;
    else pedir();
    const alVolver = () => {
      if (document.visibilityState !== 'visible' || Date.now() - ultimaAlVolver.current < 30_000) return;
      ultimaAlVolver.current = Date.now();
      pedir();
    };
    document.addEventListener('visibilitychange', alVolver);
    return () => {
      vivo = false;
      document.removeEventListener('visibilitychange', alVolver);
    };
  }, [pathname]);
  return <AvisosCtx.Provider value={{ unread: n, setUnread: setN }}>{children}</AvisosCtx.Provider>;
}

export const useAvisos = () => useContext(AvisosCtx);
