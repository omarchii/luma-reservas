'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { MAIN_NAV, isCurrent } from '@/lib/alumna/menu';

/** La sección del menú en la que estaba la página anterior (null: aún no hay ninguna, es la primera carga). */
let anterior: string | null = null;

/**
 * Cada página de la app entra subiendo cuando se pasa de una sección del menú a otra, en computadora (punto 17 de la
 * cuarta vuelta); en celular, nada. No sube en la primera carga ni al moverse dentro de una sección (del horario a
 * una clase y de vuelta). La animación (`.a-pagina`, alumna.css) no deja `transform` al terminar, para que lo `fixed`
 * de dentro siga midiéndose contra la pantalla.
 */
export default function Template({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const seccion = MAIN_NAV.find((n) => isCurrent(pathname, n))?.href ?? pathname;
  const [entra] = useState(() => anterior !== null && anterior !== seccion);
  useEffect(() => {
    anterior = seccion;
  }, [seccion]);
  return (
    <div data-pagina className={entra ? 'a-pagina' : undefined}>
      {children}
    </div>
  );
}
