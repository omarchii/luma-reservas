'use client';

import type { ListaDeAlumnas } from './alumnas-vista';
import { useContextoDeAlumnas } from './contexto';

export type VistaListaProps = { lista: ListaDeAlumnas | null; error: string | null };

/** La lista, el buscador y el botón de filtros (bloque 2 `lista-*` con el botón del bloque 4; spec 7). La llena la tarea 6. */
export function VistaLista(props: VistaListaProps) {
  void props;
  const { direccion } = useContextoDeAlumnas();
  return <section data-vista="lista" data-filtro={direccion.filtro} aria-label="Alumnas" />;
}
