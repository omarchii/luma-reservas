'use client';

import type { ClaseEquipo } from '@/lib/equipo/dia';

export type VistaDiaProps = { dia: string; clases: ClaseEquipo[] | null; error: string | null; claseAbierta: string | null };

/** El día (celular p1; computadora p3, a la izquierda). La llena B3. */
export function VistaDia({ dia }: VistaDiaProps) {
  return <section data-vista="dia" data-dia={dia} aria-label="El día" />;
}
