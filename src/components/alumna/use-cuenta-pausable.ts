'use client';

import { useEffect, useEffectEvent, useRef } from 'react';

/**
 * Corre la cuenta con lo que le queda (`quedan.current`, en ms) y devuelve con qué pararla: al pararla, descuenta lo que
 * pasó. Si ya no queda nada, acaba en el turno siguiente. Es lo que hace `useCuentaPausable` en cada tramo sin pausa,
 * suelto para probarlo sin React.
 */
export function cuentaPausable(quedan: { current: number }, alAcabar: () => void): () => void {
  const desde = Date.now();
  const timer = setTimeout(() => alAcabar(), Math.max(quedan.current, 0));
  return () => {
    clearTimeout(timer);
    quedan.current -= Date.now() - desde;
  };
}

/**
 * Una cuenta de `ms` que se pausa mientras `parado` es verdadero y sigue con lo que le quedaba (WCAG 2.2.1): la de los
 * avisos de la alumna (`aviso-listo.tsx`, con el puntero encima o ya saliendo) y la del aviso de la oferta que flota
 * (`espera/oferta-aviso.tsx`, tapado, con el puntero o el foco encima, o ya saliendo). Al acabar llama a `alAcabar`, siempre
 * al último que se le dio: cambiarlo no reinicia la cuenta. `ms` se lee solo al montar: un aviso nuevo es otro montaje
 * (su `key`).
 */
export function useCuentaPausable(ms: number, parado: boolean, alAcabar: () => void) {
  const quedan = useRef(ms);
  const acabar = useEffectEvent(alAcabar);
  useEffect(() => {
    if (parado) return;
    return cuentaPausable(quedan, () => acabar());
  }, [parado]);
}
