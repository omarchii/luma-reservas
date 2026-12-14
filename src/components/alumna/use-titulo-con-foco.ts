'use client';

import { useEffect, type RefObject } from 'react';

/** ¿Tiene el foco un campo (input, textarea o select) dentro de una hoja o ventana? */
function campoConFoco() {
  const active = document.activeElement;
  return active instanceof HTMLElement && !!active.closest('[role="dialog"]') && /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName);
}

/**
 * Al abrir una hoja de la alumna (o al cambiar de paso sin cerrarla), el lector de pantalla y el teclado empiezan en su
 * título (`ref`, con `tabIndex={-1}`). Se enfoca al montar y otra vez en el cuadro siguiente: si el paso cambió porque
 * desapareció el botón que tenía el foco, la hoja se devuelve el foco a sí misma y el segundo intento lo regresa al título.
 *
 * `respetarCampo`: si ya hay un campo con el foco dentro de una hoja (el código, por ejemplo), no se lo quita, ni en el
 * cuadro siguiente. Lo pide `ASheetHeader`. Cancelar y Quitar la pausa no tienen campos y no lo piden.
 *
 * El del panel es otro (`useFocoAlTitulo`, components/panel/alumnas/use-pasos-hoja.ts), con `preventScroll`.
 */
export function useTituloConFoco(ref: RefObject<HTMLElement | null>, { respetarCampo = false }: { respetarCampo?: boolean } = {}) {
  useEffect(() => {
    const enfocar = () => {
      if (respetarCampo && campoConFoco()) return;
      ref.current?.focus();
    };
    enfocar();
    const frame = requestAnimationFrame(enfocar);
    return () => cancelAnimationFrame(frame);
  }, [ref, respetarCampo]);
}
