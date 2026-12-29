'use client';

import { ChevronDown } from 'lucide-react';
import { Children, useEffect, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

/**
 * Una lista que enseña las primeras y se abre en su lugar: «Ver las 7» (`lista`, rep-r.js). Cada hijo es un renglón
 * (`FilaAlumna`). Vacía, solo el renglón `nadie`. Al abrirse, el foco va a la primera que apareció: el botón ya no está.
 */
export function ListaCorta({ children, tope = 5, nadie, className }: { children?: ReactNode; tope?: number; nadie: string; className?: string }) {
  const filas = Children.toArray(children);
  const [abierta, setAbierta] = useState(false);
  const primeraNueva = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (abierta) primeraNueva.current?.focus({ preventScroll: true });
  }, [abierta]);
  if (filas.length === 0) return <p className="text-[0.9375rem] leading-[1.4] text-muted-ink">{nadie}</p>;
  const hayMas = filas.length > tope && !abierta;
  return (
    <>
      <ul className={cn(LISTA, className)}>
        {(hayMas ? filas.slice(0, tope) : filas).map((fila, i) => (
          <li key={i} ref={i === tope ? primeraNueva : undefined} tabIndex={i === tope ? -1 : undefined} className="outline-none">
            {fila}
          </li>
        ))}
      </ul>
      {hayMas ? (
        <button
          type="button"
          onClick={() => setAbierta(true)}
          className="group/mas -mb-3 inline-flex min-h-11 items-center gap-2 self-start rounded-md text-[0.875rem] font-medium outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink lg:hover:text-em"
        >
          Ver las {filas.length}
          <ChevronDown aria-hidden strokeWidth={1.8} className="size-[1.125rem] text-muted-ink transition-[translate,color] duration-200 ease-ui motion-reduce:transition-none lg:group-hover/mas:translate-y-0.5 lg:group-hover/mas:text-em" />
        </button>
      ) : null}
    </>
  );
}

/** Los renglones con su línea fina, dentro de una `TarjetaReporte` (`.b-tj .r-ls`). */
export const LISTA = '-mt-1.5 -mb-2.5 [&>li+li]:border-t [&>li+li]:border-line';
