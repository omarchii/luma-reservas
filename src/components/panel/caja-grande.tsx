import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/*
 * La caja de un número o una fecha grande (`b1-num`, p1-linea.css:38-41), con las medidas de `NumeroGrande`: padding 14 10,
 * radio 20, blanca con sombra de tarjeta, gap 4, el ícono en tierra de 22 y la etiqueta de 13 a 75 %. La usan la hoja
 * «Ajustar» y «Otras fechas» de Reportes.
 */

/** Cómo se ve la caja, para cuando toda ella es un botón. `mal`: con el error de su campo, una línea de 1.5 en tierra en lugar de la sombra (`.num.mal`, linea.css:146). `linea`: en una lista blanca de computadora, una línea fina. */
export const claseDeCaja = ({ mal = false, linea = false }: { mal?: boolean; linea?: boolean } = {}) =>
  cn(
    'flex min-w-0 flex-col items-center gap-1 rounded-[1.25rem] bg-surface px-2.5 py-3.5 text-center [&>svg]:size-[1.375rem] [&>svg]:shrink-0 [&>svg]:stroke-[1.8] [&>svg]:text-em',
    mal ? 'shadow-[inset_0_0_0_1.5px_var(--em)]' : linea ? 'shadow-[inset_0_0_0_1px_var(--line)]' : 'shadow-card',
  );

export type DentroDeCajaProps = { icono: ReactNode; valor: ReactNode; etiqueta: string };

export function DentroDeCaja({ icono, valor, etiqueta }: DentroDeCajaProps) {
  return (
    <>
      {icono}
      {valor}
      <span className="text-[0.8125rem] leading-[1.3] text-muted-ink">{etiqueta}</span>
    </>
  );
}

/** La caja con, si lo lleva, su control 8 más abajo (`b2-st`, `b2-di`). */
export function CajaGrande({ mal, linea, children, ...dentro }: DentroDeCajaProps & { mal?: boolean; linea?: boolean; children?: ReactNode }) {
  return (
    <div className={claseDeCaja({ mal, linea })}>
      <DentroDeCaja {...dentro} />
      {children ? <div className="mt-2 flex w-full items-center justify-center gap-2.5">{children}</div> : null}
    </div>
  );
}
