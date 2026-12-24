'use client';

import { useEffect } from 'react';
import { conMarca } from '@/lib/compra/volver';

/*
 * La marca de la vuelta (`?volvio=`, `volver.ts`) en la dirección de esta página. Pago la pone y la quita; el resultado, ya
 * pagada la compra, solo la quita.
 */

/**
 * Sin el estado de Next (`null`): así su `replaceState` se entera de la dirección y no la vuelve a poner como estaba. Si ya
 * está así, nada.
 */
export function marcarDireccion(desde: number | null) {
  const url = new URL(window.location.href);
  const nueva = conMarca(url.href, desde);
  if (nueva !== url.pathname + url.search + url.hash) window.history.replaceState(null, '', nueva);
}

/** La compra ya está pagada: la marca se va. En otro turno, cuando Next ya puso su `replaceState` (ver `montar` del motor de Pago). */
export function QuitaMarca() {
  useEffect(() => {
    const t = setTimeout(() => marcarDireccion(null), 0);
    return () => clearTimeout(t);
  }, []);
  return null;
}
