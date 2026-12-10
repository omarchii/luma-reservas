'use client';

import type { ClaseEquipo } from '@/lib/equipo/dia';

export type VistaClaseProps = { clase: ClaseEquipo | null; error: string | null; alCerrar: () => void };

/** La clase: pantalla hija en celular y columna a la derecha en computadora. La llena B5. */
export function VistaClase({ clase }: VistaClaseProps) {
  return <section data-vista="clase" data-clase={clase?.id ?? ''} aria-label="La clase" />;
}
