'use client';

import { useLayoutEffect, useRef, type ComponentProps } from 'react';
import { isVentana } from '@/lib/breakpoints';
import { useDesktop } from '@/lib/use-desktop';

/** Lo que dice que ella ya movió la lista: desde entonces no se le vuelve a centrar. */
const MUEVE = ['pointerdown', 'touchstart', 'wheel', 'keydown'] as const;

/**
 * La lista de tarjetas: en celular se desplaza y por eso se enfoca con el tabulador; en computadora no. `data-desliza`:
 * recorrerla no regresa de pantalla (`useRegresarDeslizando`). `alCentro` (crítica 1, C6): en celular (menos de 600; desde
 * 600 la tableta como estaba, aprobado el 2026-12-15) abre con la tarjeta `data-recomendado` al centro; cada tarjeta se
 * detiene al centro con su `snap-center`. El ancho se lee con `matchMedia` (`isVentana`, el corte de 600 de las hojas)
 * en el mismo efecto, antes de pintar (`useDesktop` vale `null` al hidratar y se vería un momento en la primera). Si
 * cambia el ancho de la lista (al girar el teléfono) y ella no la ha movido, se vuelve a centrar.
 */
export function Carrusel({ alCentro = false, ...props }: ComponentProps<'ul'> & { alCentro?: boolean }) {
  const desktop = useDesktop();
  const lista = useRef<HTMLUListElement>(null);
  useLayoutEffect(() => {
    const ul = lista.current;
    if (!alCentro || !ul) return;
    let movida = false;
    const centrar = () => {
      const li = ul.querySelector<HTMLElement>(':scope > [data-recomendado]');
      if (movida || !li || isVentana()) return;
      const [u, l] = [ul.getBoundingClientRect(), li.getBoundingClientRect()];
      ul.scrollLeft += l.left + l.width / 2 - (u.left + u.width / 2);
    };
    const yaLaMovio = () => {
      movida = true;
    };
    centrar();
    for (const e of MUEVE) ul.addEventListener(e, yaLaMovio, { passive: true });
    let ancho = ul.clientWidth;
    const alCambiar = new ResizeObserver(() => {
      if (ul.clientWidth === ancho) return;
      ancho = ul.clientWidth;
      centrar();
    });
    alCambiar.observe(ul);
    return () => {
      alCambiar.disconnect();
      for (const e of MUEVE) ul.removeEventListener(e, yaLaMovio);
    };
  }, [alCentro]);
  return <ul data-desliza="" {...props} ref={lista} tabIndex={desktop ? undefined : 0} />;
}
