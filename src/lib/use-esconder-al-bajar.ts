'use client';

import { useEffect, useState } from 'react';
import { prefersReducedMotion } from '@/lib/breakpoints';

export const UMBRAL_BAJAR = 8;

/**
 * ¿Escondida después de ir de `antes` a `ahora`? Bajar esconde, subir enseña, arriba de todo se ve; un movimiento chico no
 * cambia. `alFondo`: ya llegó hasta abajo y quien la usa pidió que ahí regrese (`regresaAlFondo`): se ve.
 */
export function escondidaTras(antes: number, ahora: number, escondida: boolean, umbral = UMBRAL_BAJAR, alFondo = false): boolean {
  if (ahora <= 0 || alFondo) return false;
  const d = ahora - antes;
  if (Math.abs(d) < umbral) return escondida;
  return d > 0;
}

/** ¿Lo que se ve llega al final de la página? Medio píxel de tolerancia (el zoom deja decimales). Si no rueda, no. */
export function hastaAbajo(scrollY: number, alto: number, total: number): boolean {
  return total > alto && scrollY + alto >= total - 0.5;
}

/**
 * La barra flotante del celular se esconde al bajar y vuelve al subir (spec §4). Con movimiento reducido no se esconde.
 * `regresaCon`: un evento de `window` que la hace regresar aunque se haya bajado (la de la alumna, al recibir el punto de
 * «Mis clases»); después se esconde como siempre al bajar otra vez. `regresaAlFondo`: al llegar hasta abajo regresa aunque
 * venga bajando (solo la alumna, 4c: lo último queda a 24 de la barra); sin la opción, se queda escondida hasta subir.
 */
export function useEsconderAlBajar({
  umbral = UMBRAL_BAJAR,
  activo = true,
  regresaCon,
  regresaAlFondo = false,
}: { umbral?: number; activo?: boolean; regresaCon?: string; regresaAlFondo?: boolean } = {}): boolean {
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
        const fondo = regresaAlFondo && hastaAbajo(ahora, window.innerHeight, document.documentElement.scrollHeight);
        if (Math.abs(ahora - antes) < umbral && ahora > 0 && !fondo) return;
        const desde = antes;
        setEscondida((e) => escondidaTras(desde, ahora, e, umbral, fondo));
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
  }, [umbral, activo, regresaCon, regresaAlFondo]);
  return activo && escondida;
}
