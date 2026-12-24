'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { prefersReducedMotion } from '@/lib/breakpoints';
import { cn } from '@/lib/utils';

/*
 * Paquetes con uno señalado, en celular y tableta (parte u del dibujo de la compra, U3, aprobada en 1797934498-7a96): con
 * «Cobrar en línea» apagado, quien tocó un precio en el sitio web llega con ese paquete a la vista. En computadora, `elige-senalado`.
 */

/** El aire que debe sobrar arriba y abajo de la tarjeta para que la página no se mueva. */
const AIRE = 24;

/** Lo que baja la página para dejar la tarjeta al centro de lo que se ve (de 0 a `hasta`); 0 si ya se ve entera con su aire. */
export function cuantoBajar(tarjeta: { top: number; bottom: number }, hasta: number): number {
  if (tarjeta.top >= AIRE && tarjeta.bottom <= hasta - AIRE) return 0;
  return Math.round((tarjeta.top + tarjeta.bottom - hasta) / 2);
}

const TOQUES = ['pointerdown', 'wheel', 'keydown'] as const;

/**
 * Corre `f` al llegar y otra vez cada que se cierra una hoja que salió sola encima («Crea tu contraseña» tras entrar con
 * código, «Se liberó tu lugar», un regalo): al cerrarse, el foco va al título y la página regresa arriba. En cuanto ella toca
 * la página sin hoja encima, ya no se mueve sola. Regresa cómo quitarlo.
 */
export function alLlegar(f: () => void): () => void {
  const hayHoja = () => document.querySelector('[role="dialog"]') !== null;
  let habia = false;
  const vigila = new MutationObserver(() => {
    const hay = hayHoja();
    if (habia && !hay) f();
    habia = hay;
  });
  // Dos cuadros: la hoja de la contraseña se abre un cuadro después de cargar (`HojaYaEntraste`).
  let cuadro = requestAnimationFrame(() => {
    cuadro = requestAnimationFrame(() => {
      habia = hayHoja();
      if (!habia) f();
      vigila.observe(document.body, { childList: true, subtree: true });
    });
  });
  const alTocar = () => {
    if (!hayHoja()) quitar();
  };
  const quitar = () => {
    cancelAnimationFrame(cuadro);
    vigila.disconnect();
    for (const t of TOQUES) window.removeEventListener(t, alTocar, true);
  };
  for (const t of TOQUES) window.addEventListener(t, alTocar, { capture: true, passive: true });
  return quitar;
}

/**
 * Celular y tableta: la tarjeta del paquete que tocó (`.pq-r.gu-on`), con el contorno carbón de 2 de la marcada en «Elige tu
 * paquete» (1 de borde y 1 de sombra), sin el radio y sin cambiar de tamaño por el borde (15 de relleno, no 16). El contorno
 * se dibuja en 250 ms, 350 después de llegar; con «reducir movimiento», sale de una vez y la página llega de golpe.
 */
export function TarjetaSenalada({ className, children }: { className?: string; children: ReactNode }) {
  const tarjeta = useRef<HTMLLIElement>(null);
  useEffect(
    () =>
      alLlegar(() => {
        const t = tarjeta.current;
        // En computadora esta lista está escondida.
        if (!t?.offsetHeight) return;
        const barra = document.querySelector('[data-alumna-dock]')?.getBoundingClientRect().top ?? window.innerHeight;
        const baja = cuantoBajar(t.getBoundingClientRect(), Math.min(barra, window.innerHeight));
        if (baja !== 0) window.scrollBy({ top: baja, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
      }),
    [],
  );
  return (
    <li
      ref={tarjeta}
      aria-current="true"
      className={cn(
        'relative flex flex-wrap items-center gap-x-3 rounded-[24px] border border-ink bg-(--a-card) p-[15px] shadow-[0_0_0_1px_var(--color-ink)]',
        'transition-[border-color,box-shadow] delay-350 duration-250 ease-[ease] starting:border-transparent starting:shadow-[0_0_0_1px_transparent] motion-reduce:transition-none',
        className,
      )}
    >
      {children}
    </li>
  );
}
