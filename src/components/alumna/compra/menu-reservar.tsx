'use client';

import { useLayoutEffect, useSyncExternalStore } from 'react';

/*
 * Detrás de la ventana de Reserva hecha, `/compra/<id>` enseña el horario, y el menú de computadora marca «Reservar» como en
 * el dibujo (`o-hecha-1280`), no «Paquetes». El menú vive en el armazón y no ve qué pinta la página: ella lo avisa aquí.
 */

let puestas = 0;
const avisos = new Set<() => void>();
const suscribir = (f: () => void) => {
  avisos.add(f);
  return () => void avisos.delete(f);
};
function suma(n: 1 | -1) {
  puestas += n;
  for (const f of avisos) f();
}

/** Mientras esté en la página, el menú marca «Reservar». No pinta nada. */
export function MarcaReservar() {
  useLayoutEffect(() => {
    suma(1);
    return () => suma(-1);
  }, []);
  return null;
}

/** ¿Hay una Reserva hecha pintada en la compra? En el servidor, todavía no. */
export function useMarcaReservar(): boolean {
  return useSyncExternalStore(
    suscribir,
    () => puestas > 0,
    () => false,
  );
}
