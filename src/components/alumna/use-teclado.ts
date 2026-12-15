'use client';

import { useSyncExternalStore } from 'react';
import { pxDelTeclado } from '@/lib/teclado';

function escuchar(aviso: () => void) {
  const v = window.visualViewport;
  if (!v) return () => {};
  v.addEventListener('resize', aviso);
  v.addEventListener('scroll', aviso);
  return () => {
    v.removeEventListener('resize', aviso);
    v.removeEventListener('scroll', aviso);
  };
}

const nada = () => () => {};

/**
 * Los px que tapa el teclado del celular mientras está arriba (0 sin él, apagado o en el servidor). Escucha `visualViewport`,
 * como «Buscar alumna» del panel (sin estado propio: lo lee cuando el navegador avisa).
 */
export function useTeclado(activo = true): number {
  return useSyncExternalStore(
    activo ? escuchar : nada,
    () => (activo ? pxDelTeclado() : 0),
    () => 0,
  );
}
