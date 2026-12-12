'use client';

import type { Ficha } from '@/lib/equipo/ficha';

export type VistaFichaProps = { ficha: Ficha | null; error: string | null };

/**
 * La ficha (bloque 2 `ficha-*`; spec 7, «La ficha»). La llena la tarea 7; las secciones, la 8. «Alumnas › Sofía» y la ✕
 * **no** los pide esta vista: los pide `AlumnasVista` (`useHijaAbierta`, una sola llamada y siempre, con la ficha o con
 * `null`), porque esta solo se monta con ficha y, con una alumna que la persona no ve, la hija provisional del armazón se
 * quedaría puesta. La 7 no vuelve a llamar `useHijaAbierta` aquí: si cambia las migas, las cambia en `migasDeLaFicha`
 * (`alumnas-vista.tsx`).
 */
export function VistaFicha({ ficha }: VistaFichaProps) {
  return <section data-vista="ficha" data-alumna={ficha?.alumna.id ?? ''} aria-label="La ficha" />;
}
