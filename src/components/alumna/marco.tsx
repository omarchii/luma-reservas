import type { ReactNode } from 'react';

/**
 * El marco de toda pantalla de la alumna: lo pone su layout (src/app/alumna/layout.tsx) y la 404 de la raíz cuando la
 * dirección es la suya (src/app/not-found.tsx). La letra de lectura de la línea es de 17 px. Bajo 1024 (D-58), la
 * pantalla del celular en una columna de 560 al centro: no es un corte, se nota desde 561; a los lados queda el marfil
 * del `body`. Lo `fixed` (la barra, las hojas) se mide contra la pantalla y pone su propio tope.
 */
export function MarcoAlumna({ children }: { children: ReactNode }) {
  return (
    <div data-alumna className="min-h-dvh bg-background text-(length:--a-l-txt) leading-normal text-ink max-lg:mx-auto max-lg:max-w-[560px]">
      {children}
    </div>
  );
}
