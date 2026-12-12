'use client';

import { motion, useReducedMotion } from 'motion/react';
import { useLayoutEffect, useRef } from 'react';
import { etiquetaDeTira, horaAlCentro, pastilla, porQueNo, type HoraDeTira } from '@/lib/panel/clases/horas';
import { cn } from '@/lib/utils';
import { brincoDe, useRejilla } from './elegir';
import { TOQUE } from './vista-dia';

const conMayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/**
 * La tira de horas de «Agregar una clase» y «Mover la clase» (bloque 8, D-65; `tira8h`, p8-clases.js:36-44, y `.d-dias.b8-th`,
 * p8-clases.css:41-52): las pastillas de la tira de días, AM o PM arriba y la hora abajo. En celular, un renglón que se
 * desliza (sin barra, con imán) y abre con la elegida al centro; con el ancho de la ventana, las 16 a la vista en dos
 * renglones de ocho. La tachada va sin fondo, en línea fina y no se elige; al ratón (`title`) y al lector dice por qué.
 *
 * Es un grupo de opciones (radiogroup, como las demás de las hojas de Clases): Tab entra a la elegida y las flechas pasan a
 * la siguiente que se puede, eligiéndola (`useRejilla`). `quieta`: mientras guarda, nada cambia. `centro`: la que queda al
 * centro al abrir si no hay elegida (al mover, la hora que tiene hoy); sin ella, la primera que se puede.
 *
 * Lleva `data-desliza`: recorrerla no regresa de pantalla. La hoja solo baja desde su manija: deslizarla no se lleva la hoja.
 */
export function TiraDeHoras({
  horas,
  elegida,
  alElegir,
  etiqueta,
  centro,
  quieta = false,
}: {
  horas: readonly HoraDeTira[];
  elegida: string | null;
  alElegir: (time: string) => void;
  etiqueta: string;
  centro?: string | null;
  quieta?: boolean;
}) {
  const tira = useRef<HTMLDivElement>(null);
  const sinEfectos = useReducedMotion();
  const teclas = useRejilla(
    horas.map((h) => ({ value: h.time, libre: h.libre })),
    elegida,
    alElegir,
    quieta,
  );
  const alCentro = horaAlCentro(horas, elegida, centro);
  // Una sola vez, al abrir: después la mueven el dedo o el foco (con las flechas, el navegador trae la enfocada a la vista).
  const puesta = useRef(false);
  useLayoutEffect(() => {
    const t = tira.current;
    if (!t || puesta.current) return;
    const centrar = () => {
      // Sin ancho aún no se ve: espera a que se vea.
      if (puesta.current || t.clientWidth === 0) return;
      puesta.current = true;
      const el = alCentro ? t.querySelector<HTMLElement>(`[data-hora="${alCentro}"]`) : null;
      // En dos renglones no se desliza: no hace nada.
      if (el) t.scrollLeft = Math.max(0, el.offsetLeft - (t.clientWidth - el.offsetWidth) / 2);
    };
    centrar();
    if (puesta.current) return;
    const ro = new ResizeObserver(centrar);
    ro.observe(t);
    return () => ro.disconnect();
  }, [alCentro]);

  return (
    // El ancho que manda es el de la hoja por dentro, no el de la pantalla: en tableta también es ventana (D-64).
    <div className="@container/horas">
      <div
        ref={tira}
        role="radiogroup"
        aria-label={etiqueta}
        aria-disabled={quieta || undefined}
        data-desliza=""
        className={cn(
          // Celular: sale hasta las orillas de la hoja (su relleno es de 24), 6 entre pastillas, sin barra y sin rebote.
          'relative -mx-6 -my-2 flex snap-x snap-proximity scroll-px-6 gap-1.5 overflow-x-auto overscroll-x-contain px-6 pt-2 pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
          // Desde 27rem por dentro (la ventana de computadora y tableta mide 476), las 16 a la vista en dos renglones de ocho.
          '@min-[27rem]/horas:m-0 @min-[27rem]/horas:grid @min-[27rem]/horas:grid-cols-8 @min-[27rem]/horas:overflow-visible @min-[27rem]/horas:p-0',
        )}
      >
        {horas.map((h, i) => {
          const on = h.libre && h.time === elegida;
          const { arriba, abajo } = pastilla(h.time);
          const porque = porQueNo(h);
          return (
            <motion.button
              key={h.time}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={etiquetaDeTira(h)}
              title={porque ? conMayuscula(porque) : undefined}
              disabled={!h.libre}
              data-hora={h.time}
              onClick={() => alElegir(h.time)}
              {...teclas(i)}
              // Al elegirla entra con un pulso (vuelta 3, p8-clases.css:74).
              {...brincoDe(on, sinEfectos)}
              className={cn(
                TOQUE,
                // 60 de ancho y 64 de alto (`.d-dias button`, libre-d.css:165); en dos renglones, 44 (p8-clases.css:50).
                'flex h-16 shrink-0 grow-0 basis-[3.75rem] snap-start flex-col items-center justify-center gap-[3px] rounded-full disabled:active:scale-100',
                '@min-[27rem]/horas:h-11 @min-[27rem]/horas:gap-0.5',
                on ? 'bg-ink text-background' : h.libre ? 'bg-card shadow-card lg:hover:bg-arena' : 'cursor-default text-muted-ink shadow-[inset_0_0_0_1px_var(--line-2)]',
              )}
            >
              <span className={cn('text-[0.6875rem] leading-none font-semibold tracking-[.1em]', !on && 'text-muted-ink')}>{arriba}</span>
              <b
                className={cn(
                  'font-heading text-[1.0625rem] leading-none font-normal tracking-[-.01em]',
                  '@min-[27rem]/horas:text-[0.9375rem]',
                  !h.libre && 'line-through decoration-[1.5px]',
                )}
              >
                {abajo}
              </b>
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}
