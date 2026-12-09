'use client';

import { createContext, useContext, useLayoutEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

/**
 * Dónde se parte en dos columnas, en rem (el rem crece con la letra de Mi cuenta, globals.css:108-109).
 * `ancho`: 56rem (por omisión). `bajo`: 43rem; a 1024 con el menú abierto y letra normal el contenedor mide
 * 1024 − 232 − 80 = 712 px y la columna se queda; con «grande» o «más grande» no cabe y lo de la derecha se va.
 * Las clases van escritas enteras: Tailwind no arma nombres de clase en tiempo de ejecución.
 */
const CORTES = {
  ancho: {
    rem: 56,
    rejilla: '@min-[56rem]:grid @min-[56rem]:grid-cols-[minmax(0,1fr)_25.25rem] @min-[56rem]:items-start @min-[56rem]:gap-0',
    izquierda: '@min-[56rem]:pr-8',
    lado: '@min-[56rem]:sticky @min-[56rem]:top-6 @min-[56rem]:border-l @min-[56rem]:border-line @min-[56rem]:pl-8',
    arriba: 'order-first @min-[56rem]:order-none',
    no: 'hidden @min-[56rem]:flex',
  },
  bajo: {
    rem: 43,
    rejilla: '@min-[43rem]:grid @min-[43rem]:grid-cols-[minmax(0,1fr)_25.25rem] @min-[43rem]:items-start @min-[43rem]:gap-0',
    izquierda: '@min-[43rem]:pr-8',
    lado: '@min-[43rem]:sticky @min-[43rem]:top-6 @min-[43rem]:border-l @min-[43rem]:border-line @min-[43rem]:pl-8',
    arriba: 'order-first @min-[43rem]:order-none',
    no: 'hidden @min-[43rem]:flex',
  },
} as const;

type Props = {
  children: React.ReactNode;
  lado: React.ReactNode;
  /** Nombre de la columna para el lector de pantalla. */
  ladoLabel?: string;
  /** Sin lugar para dos columnas: abajo (por omisión), arriba o no se muestra (lo secundario se quita primero, DESIGN_RULES §6). */
  enAngosto?: 'abajo' | 'arriba' | 'no';
  /** Dónde se parte (ver `CORTES`). `bajo` solo donde la columna es lo principal (Galería). */
  corte?: keyof typeof CORTES;
  className?: string;
};

/** ¿Se ve la columna? `null` antes de medir (el primer pintado). */
const HayLado = createContext<boolean | null>(null);

/** Lo de adentro de `ConLado` que no se decide con CSS (columna u hoja): el mismo corte que la rejilla. */
export function useHayLado() {
  return useContext(HayLado);
}

/** Pinta `children` solo si la columna se ve (`hay`) o solo si no se ve (`hay={false}`); antes de medir, nada. */
export function SiHayLado({ hay, children }: { hay: boolean; children: React.ReactNode }) {
  return useHayLado() === hay ? children : null;
}

/**
 * La página con su columna a la derecha en computadora (dibujo `d-con`, libre-d.css:52-54: columna de 404 px,
 * línea fina a la izquierda, 32 px de aire y 18 px entre piezas). Las piezas de adentro pueden usar `@min-[56rem]:`
 * (o `@min-[43rem]:` con `corte="bajo"`) del mismo contenedor. El contenedor no lleva relleno propio: se mide su `clientWidth`.
 */
export function ConLado({ children, lado, ladoLabel, enAngosto = 'abajo', corte = 'ancho', className }: Props) {
  const c = CORTES[corte];
  const ref = useRef<HTMLDivElement>(null);
  const [hay, setHay] = useState<boolean | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const medir = () => setHay(el.clientWidth >= c.rem * parseFloat(getComputedStyle(document.documentElement).fontSize));
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    // Cambiar la letra mueve el corte sin cambiar el ancho: también se vuelve a medir.
    const mo = new MutationObserver(medir);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-letra'] });
    return () => {
      ro.disconnect();
      mo.disconnect();
    };
  }, [c.rem]);
  return (
    <HayLado.Provider value={hay}>
      <div ref={ref} className={cn('@container', className)}>
        <div className={cn('flex flex-col gap-4', c.rejilla)}>
          <div className={cn('flex min-w-0 flex-col gap-4', c.izquierda)}>{children}</div>
          <aside aria-label={ladoLabel} className={cn('flex min-w-0 flex-col gap-[1.125rem]', c.lado, enAngosto === 'arriba' && c.arriba, enAngosto === 'no' && c.no)}>
            {lado}
          </aside>
        </div>
      </div>
    </HayLado.Provider>
  );
}
