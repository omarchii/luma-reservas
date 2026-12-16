'use client';

import { createContext, useContext, useLayoutEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

/**
 * Dónde se parte en dos columnas, en rem (el rem crece con la letra de Cuenta, globals.css:108-109).
 * `ancho`: 56rem (por omisión). `bajo`: 43rem; a 1024 con el menú abierto y letra normal el contenedor mide
 * 1024 − 232 − 80 = 712 px y la columna se queda; con «grande» o «más grande» no cabe y lo de la derecha se va.
 * La rejilla se come el aire derecho de la página (los 40 de `<main>`; 24 en el armazón del celular: con `bajo`, la columna ya
 * cabe desde 736) y la columna pone el suyo (32 y 32, .d-de2): así el centro mide lo del dibujo. `ConLado` va dentro de
 * `AnchoPagina` (crítica 1, F4): como se come los 40 de la derecha, con el tope de 1280 las dos columnas topan en 1360.
 * Las clases van escritas enteras: Tailwind no arma nombres de clase en tiempo de ejecución.
 */
const CORTES = {
  ancho: {
    rem: 56,
    rejilla: '@min-[56rem]:grid @min-[56rem]:grid-cols-[minmax(0,1fr)_25.25rem] @min-[56rem]:gap-0 max-lg:@min-[56rem]:-mr-6 lg:@min-[56rem]:-mr-10',
    izquierda: '@min-[56rem]:pr-8 @min-[56rem]:[--titulo-pc:2rem]',
    lado: '@min-[56rem]:border-l @min-[56rem]:border-line @min-[56rem]:px-8',
    pegado: '@min-[56rem]:sticky @min-[56rem]:top-6',
    arriba: 'order-first @min-[56rem]:order-none',
    no: 'hidden @min-[56rem]:flex',
  },
  bajo: {
    rem: 43,
    rejilla: '@min-[43rem]:grid @min-[43rem]:grid-cols-[minmax(0,1fr)_25.25rem] @min-[43rem]:gap-0 max-lg:@min-[43rem]:-mr-6 lg:@min-[43rem]:-mr-10',
    izquierda: '@min-[43rem]:pr-8 @min-[43rem]:[--titulo-pc:2rem]',
    lado: '@min-[43rem]:border-l @min-[43rem]:border-line @min-[43rem]:px-8',
    pegado: '@min-[43rem]:sticky @min-[43rem]:top-6',
    arriba: 'order-first @min-[43rem]:order-none',
    no: 'hidden @min-[43rem]:flex',
  },
} as const;

/** Ancho del contenido (sin relleno ni borde) con decimales; `getComputedStyle` no lo cambian las transformaciones. */
function anchoContenido(el: HTMLElement) {
  const s = getComputedStyle(el);
  const w = parseFloat(s.width);
  if (s.boxSizing !== 'border-box') return w;
  return w - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight) - parseFloat(s.borderLeftWidth) - parseFloat(s.borderRightWidth);
}

type Props = {
  children: React.ReactNode;
  /** Lo de la columna. `null`: hoy no hay; lo de la izquierda toma todo el ancho y sigue montado (Clases, con y sin clase abierta). */
  lado: React.ReactNode;
  /** Nombre de la columna para el lector de pantalla (obligatorio: un `<aside>` sin nombre no se distingue de otro). */
  ladoLabel: string;
  /**
   * Sin lugar para dos columnas: abajo (por omisión), arriba o no se muestra (lo secundario se quita primero, DESIGN_RULES §6).
   * `arriba` la sube solo en pantalla (`order-first`): en el HTML sigue después de `children`, así que el Tab y el lector
   * de pantalla la recorren al final (WCAG 1.3.2). Úsese solo si lo de la columna se entiende leído después.
   * `sola`: se ve solo la columna (una hija: la clase toma el lugar del día); lo de la izquierda sigue montado, oculto.
   */
  enAngosto?: 'abajo' | 'arriba' | 'no' | 'sola';
  /** Dónde se parte (ver `CORTES`). `bajo` solo donde la columna es lo principal (Galería). */
  corte?: keyof typeof CORTES;
  className?: string;
};

/** ¿Se ve la columna? `null` antes de medir: en el HTML del servidor y hasta el primer efecto. */
const HayLado = createContext<boolean | null>(null);

/**
 * Lo de adentro de `ConLado` que no se decide con CSS (columna u hoja): el mismo corte que la rejilla. Empieza en
 * `null` (servidor e hidratación) y pasa a `true`/`false` al medir.
 */
export function useHayLado() {
  return useContext(HayLado);
}

/**
 * Pinta `children` solo si la columna se ve (`hay`) o solo si no se ve (`hay={false}`); antes de medir, nada.
 * Solo para elegir entre lo que va en la columna y lo que abre una hoja (lo que el CSS no puede decidir): lo de
 * adentro no está en el HTML del servidor y aparece al hidratar, así que lo que solo se muestra o se esconde va con
 * clases del contenedor (`@min-[56rem]:hidden`, `hidden @min-[56rem]:block`), que ya vienen bien desde el servidor.
 */
export function SiHayLado({ hay, children }: { hay: boolean; children: React.ReactNode }) {
  return useHayLado() === hay ? children : null;
}

/**
 * La página con su columna a la derecha en computadora (dibujo `d-con`, libre-d.css:52-54: columna de 404 px, que
 * empieza a la altura del título: el `PageHead` va adentro, como primer hijo, y ahí mide 32 (`--titulo-pc`),
 * línea fina a la izquierda, 32 px de aire y 18 px entre piezas). Las piezas de adentro pueden usar `@min-[56rem]:`
 * (o `@min-[43rem]:` con `corte="bajo"`) del mismo contenedor. Se mide el ancho del contenido (sin relleno ni borde, con
 * decimales), lo mismo que mide la consulta del contenedor: `className` puede llevar relleno sin que JS y CSS decidan distinto.
 */
export function ConLado({ children, lado, ladoLabel, enAngosto = 'abajo', corte = 'ancho', className }: Props) {
  const c = CORTES[corte];
  const ref = useRef<HTMLDivElement>(null);
  const [hay, setHay] = useState<boolean | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const limite = () => c.rem * parseFloat(getComputedStyle(document.documentElement).fontSize);
    // Ancho del contenido como lo ve `@container` (clientWidth es entero y trae el relleno: a 895.6 px decidía distinto).
    let ancho = anchoContenido(el);
    const medir = () => setHay(ancho >= limite());
    medir();
    const ro = new ResizeObserver(([e]) => {
      ancho = e ? e.contentRect.width : anchoContenido(el);
      medir();
    });
    ro.observe(el);
    // Cambiar la letra mueve el corte (y a veces el ancho): se vuelve a medir todo.
    const mo = new MutationObserver(() => {
      ancho = anchoContenido(el);
      medir();
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-letra'] });
    return () => {
      ro.disconnect();
      mo.disconnect();
    };
  }, [c.rem]);
  // El árbol de la izquierda es el mismo con y sin columna: React no vuelve a montar lo de adentro.
  const conLado = lado !== null;
  return (
    <HayLado.Provider value={conLado ? hay : false}>
      <div ref={ref} className={cn('@container', className)}>
        <div className={cn('flex flex-col gap-4', conLado && c.rejilla)}>
          <div className={cn('flex min-w-0 flex-col gap-4', conLado && c.izquierda, conLado && enAngosto === 'sola' && c.no)}>{children}</div>
          {conLado && (
            <aside aria-label={ladoLabel} className={cn('flex min-w-0 flex-col', c.lado, enAngosto === 'arriba' && c.arriba, enAngosto === 'no' && c.no)}>
              {/* La línea corre de arriba a abajo; lo que se queda a la vista es lo de adentro. */}
              <div className={cn('flex min-w-0 flex-col gap-[1.125rem]', c.pegado)}>{lado}</div>
            </aside>
          )}
        </div>
      </div>
    </HayLado.Provider>
  );
}
