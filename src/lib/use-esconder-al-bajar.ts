'use client';

import { useEffect, useState } from 'react';
import { prefersReducedMotion } from '@/lib/breakpoints';

export const UMBRAL_BAJAR = 8;

/** ¿Escondida después de ir de `antes` a `ahora`? Bajar esconde, subir enseña, arriba de todo se ve; un movimiento chico no cambia. */
export function escondidaTras(antes: number, ahora: number, escondida: boolean, umbral = UMBRAL_BAJAR): boolean {
  if (ahora <= 0) return false;
  const d = ahora - antes;
  if (Math.abs(d) < umbral) return escondida;
  return d > 0;
}

/**
 * La barra flotante del celular se esconde al bajar y vuelve al subir (spec §4). Con movimiento reducido no se esconde.
 * `regresaCon`: un evento de `window` que la hace regresar aunque se haya bajado (la de la alumna, al recibir el punto de
 * «Mis clases»); después se esconde como siempre al bajar otra vez.
 */
export function useEsconderAlBajar({ umbral = UMBRAL_BAJAR, activo = true, regresaCon }: { umbral?: number; activo?: boolean; regresaCon?: string } = {}): boolean {
  const [escondida, setEscondida] = useState(false);
  // Al apagarse o volver a prenderse empieza a la vista (se ajusta al pintar, no en el efecto).
  const [activoAntes, setActivoAntes] = useState(activo);
  if (activoAntes !== activo) {
    setActivoAntes(activo);
    setEscondida(false);
  }
  useEffect(() => {
    if (!activo || prefersReducedMotion()) return;
    let antes = window.scrollY;
    let cuadro = 0;
    const alMover = () => {
      if (cuadro) return;
      cuadro = requestAnimationFrame(() => {
        cuadro = 0;
        const ahora = window.scrollY;
        if (Math.abs(ahora - antes) < umbral && ahora > 0) return;
        const desde = antes;
        setEscondida((e) => escondidaTras(desde, ahora, e, umbral));
        antes = ahora;
      });
    };
    const regresar = () => setEscondida(false);
    window.addEventListener('scroll', alMover, { passive: true });
    if (regresaCon) window.addEventListener(regresaCon, regresar);
    return () => {
      window.removeEventListener('scroll', alMover);
      if (regresaCon) window.removeEventListener(regresaCon, regresar);
      if (cuadro) cancelAnimationFrame(cuadro);
    };
  }, [umbral, activo, regresaCon]);
  return activo && escondida;
}
