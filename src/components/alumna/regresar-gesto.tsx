'use client';

import { useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { ponerSalida, quitarSalida, salidaDelGesto } from '@/lib/alumna/salidas';
import { useDesktop } from '@/lib/use-desktop';
import { useRegresarDeslizando } from '@/lib/use-regresar-deslizando';

type Router = ReturnType<typeof useRouter>;
/** Qué hace la ✕ o la flecha; recibe el router del armazón (fuera de él, como en las pruebas que pintan una ✕ sola, no hay). */
type Salir = (router: Router) => void;
type Salida = { readonly current: Salir };

const Anotar = createContext<((salida: Salida) => () => void) | null>(null);

/**
 * Regresar deslizando en la app de la alumna (DESIGN_RULES §6, 2026-12-14): la misma pieza del panel
 * (`useRegresarDeslizando`), y hace lo mismo que la ✕ o la flecha de la pantalla que se ve, que se anotan con
 * `useSalidaDelGesto`. Sin ninguna (las de la barra de abajo), nada. Como en el panel, por debajo de 1024 px; no con una
 * hoja abierta ni desde lo que se desliza de lado (`data-desliza`), y no regresa otra vez si el navegador ya regresó con
 * su propio gesto (Safari sin instalar): eso lo cuida la pieza. Solo el gesto: nada se mueve con el dedo.
 */
export function GestoRegresar({ children }: { children: React.ReactNode }) {
  const salidas = useRef<readonly Salida[]>([]);
  const [hay, setHay] = useState(false);
  const anotar = useCallback((salida: Salida) => {
    salidas.current = ponerSalida(salidas.current, salida);
    setHay(true);
    return () => {
      salidas.current = quitarSalida(salidas.current, salida);
      setHay(salidas.current.length > 0);
    };
  }, []);
  const router = useRouter();
  const regresar = useCallback(() => salidaDelGesto(salidas.current)?.current(router), [router]);
  useRegresarDeslizando(regresar, { activo: useDesktop() === false && hay });
  return <Anotar.Provider value={anotar}>{children}</Anotar.Provider>;
}

/** La ✕ o la flecha de una pantalla dice qué hace: el gesto hará lo mismo mientras esté montada. Fuera del armazón, nada. */
export function useSalidaDelGesto(salir: Salir) {
  const anotar = useContext(Anotar);
  const salida = useRef(salir);
  useEffect(() => {
    salida.current = salir;
  }, [salir]);
  useEffect(() => anotar?.(salida), [anotar]);
}

/** Para la flecha que es una liga fija (`CabeceraCelular`, de servidor): el gesto va a la misma dirección. No pinta nada. */
export function SalidaDelGesto({ href }: { href: string }) {
  useSalidaDelGesto((router) => router.push(href));
  return null;
}
