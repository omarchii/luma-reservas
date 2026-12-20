'use client';

import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { ET } from '@/components/alumna/et';
import { prefersReducedMotion } from '@/lib/breakpoints';
import { cn } from '@/lib/utils';
import { zoomDe } from '@/lib/zoom';

/** La sección cuyo título ya pasó esta altura (px desde arriba) es la que se está leyendo. */
const LINEA = 120;

/**
 * «En esta página» (`.f2-esp` del dibujo): solo en computadora, fijo a 32 px de arriba. Marca la sección que se está
 * leyendo (`aria-current="location"`); al final de la página, la última. Al tocar una, baja hasta ella (sin animación si
 * pidió reducir el movimiento), la deja marcada aunque no alcance a subir hasta arriba, y le pasa el foco a su título.
 * Esa marca se suelta en cuanto ella se mueve sola (rueda, dedo o teclado).
 */
export function IndicePoliticas({ secciones, className }: { secciones: { id: string; titulo: string }[]; className?: string }) {
  const ids = secciones.map((s) => s.id).join(' ');
  const [actual, setActual] = useState(secciones[0]?.id ?? '');
  const fijado = useRef<string | null>(null);

  useEffect(() => {
    const lista = ids.split(' ');
    let cuadro = 0;
    const medir = () => {
      cuadro = 0;
      if (fijado.current) return setActual(fijado.current);
      let id = lista[0];
      // LINEA va en px del marco: en monitor grande se multiplica por su zoom (crítica 1, PC3).
      for (const x of lista) {
        const e = document.getElementById(x);
        if ((e?.getBoundingClientRect().top ?? Infinity) <= LINEA * (e ? zoomDe(e) : 1)) id = x;
      }
      const alFinal = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
      setActual(alFinal ? lista[lista.length - 1] : id);
    };
    const pedir = () => {
      if (!cuadro) cuadro = requestAnimationFrame(medir);
    };
    const suelta = () => {
      fijado.current = null;
    };
    pedir();
    window.addEventListener('scroll', pedir, { passive: true });
    window.addEventListener('resize', pedir);
    window.addEventListener('wheel', suelta, { passive: true });
    window.addEventListener('touchstart', suelta, { passive: true });
    window.addEventListener('keydown', suelta);
    return () => {
      cancelAnimationFrame(cuadro);
      window.removeEventListener('scroll', pedir);
      window.removeEventListener('resize', pedir);
      window.removeEventListener('wheel', suelta);
      window.removeEventListener('touchstart', suelta);
      window.removeEventListener('keydown', suelta);
    };
  }, [ids]);

  function ir(e: MouseEvent<HTMLAnchorElement>, id: string) {
    const destino = document.getElementById(id);
    if (!destino) return;
    e.preventDefault();
    fijado.current = id;
    setActual(id);
    const quieto = prefersReducedMotion();
    destino.scrollIntoView({ behavior: quieto ? 'auto' : 'smooth', block: 'start' });
    // Solo cambia el ancla (la ruta y `?ver=` se quedan): Next lo integra sin cambiar de segmento, y aquí no sigue
    // ningún `router.refresh()` (lo que rompía Tu salud, B1 de la revisión del 2026-12-04). `replace`: «atrás» no se llena de anclas.
    window.history.replaceState(null, '', `#${id}`);
    destino.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
  }

  return (
    <nav aria-label="En esta página" className={cn('flex flex-col gap-2 lg:sticky lg:top-8', className)}>
      <p className={ET}>En esta página</p>
      <ol className="flex flex-col">
        {secciones.map((s) => {
          const on = actual === s.id;
          return (
            <li key={s.id}>
              <a
                href={`#${s.id}`}
                onClick={(e) => ir(e, s.id)}
                aria-current={on ? 'location' : undefined}
                className={cn(
                  'block border-l-2 py-[7px] pl-3.5 text-[15px] leading-normal outline-none transition-colors duration-300 focus-visible:ring-2 focus-visible:ring-ink motion-reduce:transition-none',
                  on ? 'border-em font-semibold text-ink' : 'border-[rgb(44_44_44/0.12)] text-(--a-txt2) hover:text-ink',
                )}
              >
                {s.titulo}
              </a>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
