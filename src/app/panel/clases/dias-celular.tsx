'use client';

export type DiasCelularProps = { dia: string };

/** Los días que se recorren en celular (p1). La llena B4. */
export function DiasCelular({ dia }: DiasCelularProps) {
  return <div data-vista="dias" data-dia={dia} />;
}
