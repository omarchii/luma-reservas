'use client';

import { useSearchParams } from 'next/navigation';
import { useCallback } from 'react';

export type HorarioParam = 'dia' | 'vista' | 'coach' | 'semana';

/**
 * Lo que la alumna está viendo (el día, Día o Semana, la coach) vive en la dirección: `?dia=2026-12-03` (lectura 3).
 * Se cambia con history.replaceState, sin pedir nada al servidor; Next lo refleja en useSearchParams.
 */
export function useHorarioParam(name: HorarioParam): [string | null, (value: string | null) => void] {
  const params = useSearchParams();
  const set = useCallback(
    (value: string | null) => {
      const next = new URLSearchParams(window.location.search);
      if (value === null) next.delete(name);
      else next.set(name, value);
      const q = next.toString();
      window.history.replaceState(null, '', `${window.location.pathname}${q ? `?${q}` : ''}`);
    },
    [name],
  );
  return [params.get(name), set];
}

/** El horario en el día y con el filtro que estaba: para regresar de Elegir lugar. */
export function horarioHref(dia: string, coach: string | null): string {
  const q = new URLSearchParams({ dia });
  if (coach) q.set('coach', coach);
  return `/?${q.toString()}`;
}
