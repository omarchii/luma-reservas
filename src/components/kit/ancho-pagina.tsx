import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

/** Las clases del tope: las usan `AnchoPagina` y «Dónde estás» (breadcrumbs.tsx), que va antes de la página, en el armazón. */
export const ANCHO_PAGINA = 'mx-auto w-full max-w-[1280px]';

/**
 * El ancho de una página del panel (crítica 1, F4; spec §7; `.c1a-m-t1280 .d-pg`, c1-a.css:20): tope de 1280 al centro. Con
 * los 40 de `<main>` en computadora (shell.tsx), el relleno de cada lado queda en `max(40px, (100% - 1280px) / 2)`, igual que
 * Ajustes antes. Con `ConLado` adentro, su rejilla se come los 40 de la derecha: las dos columnas juntas topan en 1360 con sus
 * rellenos (`.d-pg.d-con`, c1-a.css:24). «Dónde estás» lleva el mismo tope (en el dibujo va dentro de `.d-pg`, libre-d.js:76):
 * pasado el tope se mueve con el título. La usan todas las páginas del panel menos Cuenta, que se queda en 960 (un formulario),
 * y Avisos, en su ancho (la lista en tests/ancho-pagina.test.tsx). Se puede pintar en el servidor.
 */
export function AnchoPagina({ className, ...props }: ComponentProps<'div'>) {
  return <div {...props} className={cn(ANCHO_PAGINA, className)} />;
}
