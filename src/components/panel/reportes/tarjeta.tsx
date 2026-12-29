import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** La tarjeta blanca de Reportes (`b-tj`, rep-b.css). Su letra lleva el alto de renglón del dibujo (1.4), no el del panel (1.5). La clase va suelta para cuando la tarjeta es una liga (la portada). */
export const TARJETA = 'leading-[1.4] flex flex-col gap-4 rounded-card bg-surface p-5 shadow-card ventana:p-7';
/** Las etiquetas en mayúsculas: «REPORTES», «OCUPACIÓN» (`n-et`, rep-base.css). */
export const ETIQUETA = 'text-[0.8125rem] font-medium tracking-[.16em] text-muted-ink uppercase';
/** Dos columnas; hasta 1100 px, una bajo la otra (`b-col`). */
export const COLUMNAS = 'grid items-start gap-5 min-[1101px]:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] [&>div]:flex [&>div]:min-w-0 [&>div]:flex-col [&>div]:gap-5';
/** Los renglones con su línea fina, dentro de una `TarjetaReporte` (`.b-tj .r-ls`). Aquí y no en `ListaCorta`: un texto exportado de un archivo de cliente no llega al servidor. */
export const LISTA = '-mt-1.5 -mb-2.5 [&>li+li]:border-t [&>li+li]:border-line';

export function TarjetaReporte({ className, ...props }: ComponentProps<'section'>) {
  return <section {...props} className={cn(TARJETA, className)} />;
}

/** El título de una tarjeta y lo que le sigue en chico: «Quién repite · 2 o más veces» (`r-h2`). */
export function TituloDeTarjeta({ children, apoyo, id }: { children: ReactNode; apoyo?: ReactNode; id?: string }) {
  return (
    <h2 id={id} className="text-[1.25rem] leading-[1.2] ventana:text-[1.375rem]">
      {children}
      {apoyo ? <small className="font-sans text-[0.9375rem] leading-none text-muted-ink"> · {apoyo}</small> : null}
    </h2>
  );
}
