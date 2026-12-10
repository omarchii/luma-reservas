import { X } from 'lucide-react';
import { Marca } from '@/components/alumna/marca';
import { LigaRegreso } from '@/components/alumna/rastro';
import { cn } from '@/lib/utils';

/**
 * `.camp`: 44 px, blanca con la sombra de tarjeta. La usan la campana (`campana.tsx`), la ✕ de las páginas hijas, que
 * va en su lugar, y la ✕ de Tus avisos en celular (D-32, punto 5). Vive aquí y no en `campana.tsx` porque aquel es de cliente: una constante que se importa de un módulo
 * `'use client'` desde el servidor no llega como texto.
 */
export const CIRCULO_CAMPANA =
  'relative grid size-11 shrink-0 place-items-center rounded-full bg-(--a-card) shadow-(--a-card-shadow) outline-none transition-colors duration-300 focus-visible:ring-2 focus-visible:ring-ink motion-reduce:transition-none';

/**
 * La ✕ de una página hija que es una vuelta hacia atrás (D-32, 2026-12-06): en el lugar y del tamaño de la campana, y
 * es la única salida. Regresa a la pantalla de la app de donde venía y, si no la hay (llegó por liga, correo o aviso, o
 * recargó), a la madre (J1 y D-56, `LigaRegreso`). Sin JS, una liga a la madre. Su nombre dice a dónde regresa (A14).
 * El ícono, como `.ln .ic` del dibujo: 16 px y trazo 2. Al pasar el cursor, arena, como la campana de computadora
 * (`.camp:not(.on):hover`). Celular: la pone `CabeceraHija`. Computadora: cada página, al final del renglón del título
 * (`ponCamp`).
 */
export function CerrarHija({ href, nombre, className }: { href: string; nombre: string; className?: string }) {
  return (
    <LigaRegreso madre={{ href, nombre }} className={cn(CIRCULO_CAMPANA, 'hover:bg-(--a-sand)', className)}>
      <X aria-hidden className="size-4" strokeWidth={2} />
    </LigaRegreso>
  );
}

/** `.cab` de celular: la campana a 16 px de arriba y lo de abajo a 24 de ella. La columna arranca a 20: sube 4. */
export const CABECERA_CEL = '-mt-1 flex min-h-11 items-center gap-3 lg:hidden';

/**
 * La cabecera de celular de una página hija: el mismo renglón que el de las pestañas (`CabeceraCel`), con LÜMA y la ✕
 * donde va la campana. Aparte de `CabeceraCel` para no cargar la campana (y sus avisos) donde no va.
 */
export function CabeceraHija({ madre, className }: { madre: { href: string; nombre: string }; className?: string }) {
  return (
    <div className={cn(CABECERA_CEL, className)}>
      <Marca className="mr-auto" />
      <CerrarHija href={madre.href} nombre={madre.nombre} />
    </div>
  );
}
