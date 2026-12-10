'use client';

import type { SemanaEquipo } from '@/lib/equipo/semana';

export type VistaSemanaProps = { semana: SemanaEquipo | null; error: string | null; lunes: string; dia: string; foto: string | null };

/** La semana, solo en computadora. La llena B6. */
export function VistaSemana({ lunes }: VistaSemanaProps) {
  return <section data-vista="semana" data-semana={lunes} aria-label="La semana" />;
}
