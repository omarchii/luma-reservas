'use client';

import type { PropsDeHoja } from './contexto';

/** Cerrar el día, la mañana o la tarde, y volver a abrirlos (spec 6.2). La llena la tarea B12: hasta entonces no pinta nada. */
export function HojaCerrarDia(props: PropsDeHoja<'cerrar-dia' | 'reabrir'>) {
  void props;
  return null;
}
