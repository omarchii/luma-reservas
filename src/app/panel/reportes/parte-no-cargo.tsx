'use client';

import { TriangleAlert } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useLayoutEffect, useRef, useState } from 'react';
import { useReintentar } from '@/app/panel/clases/tropiezo';
import { Button } from '@/components/ui/button';

/**
 * «Esta parte no cargó.» y su liga, dentro de su tarjeta (`parteMal`, rep-r-3.js; `z-pmal`, rep-r.css). «Intentar de nuevo»
 * vuelve a leer la portada, con lo demás a la vista. Si ya cargó, el foco pasa a la tarjeta (`tarjeta`, su id).
 */
export function ParteNoCargo({ tarjeta }: { tarjeta: string }) {
  const router = useRouter();
  const [pendiente, reintentar] = useReintentar(() => router.refresh());
  // Cada vez que vuelve a fallar el aviso se monta de nuevo, para que el lector lo repita.
  const [antes, setAntes] = useState(pendiente);
  const [intento, setIntento] = useState(0);
  if (antes !== pendiente) {
    setAntes(pendiente);
    if (!pendiente) setIntento(intento + 1);
  }
  const caja = useRef<HTMLDivElement>(null);
  // La limpieza de `useLayoutEffect` corre antes de quitar la liga: todavía se sabe si tenía el foco.
  useLayoutEffect(() => {
    const suya = caja.current;
    return () => {
      if (!suya?.contains(document.activeElement)) return;
      requestAnimationFrame(() => {
        if (document.activeElement === document.body) document.getElementById(tarjeta)?.focus({ preventScroll: true });
      });
    };
  }, [tarjeta]);
  return (
    <div ref={caja} className="flex min-h-11 flex-wrap items-center gap-x-3">
      <p key={intento} role="alert" className="flex items-center gap-2 text-[0.875rem] leading-[1.35] font-medium text-em">
        <TriangleAlert aria-hidden className="size-[1.125rem] shrink-0" strokeWidth={1.8} />
        <span>Esta parte no cargó.</span>
      </p>
      <Button variant="link" loading={pendiente} onClick={reintentar}>
        Intentar de nuevo
      </Button>
    </div>
  );
}
