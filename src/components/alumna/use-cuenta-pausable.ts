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
 * (su `key`). En las pruebas de navegador, además, la pausa el interruptor de las fotos (`cuentasQuietas`).
 */
export function useCuentaPausable(ms: number, parado: boolean, alAcabar: () => void) {
  const quedan = useRef(ms);
  const acabar = useEffectEvent(alAcabar);
  useEffect(() => {
    if (parado) return;
    const correr = () => cuentaPausable(quedan, () => acabar());
    return process.env.NEXT_PUBLIC_E2E === '1' ? conInterruptor(correr) : correr();
  }, [parado]);
}

/** El evento con que las pruebas mueven el interruptor (`cuentasQuietas` de tests/e2e/capturas-comun.ts). */
export const CUENTAS_QUIETAS = 'luma:cuentas-quietas';

/**
 * Solo en las pruebas de navegador (`NEXT_PUBLIC_E2E=1`, lo pone playwright.config.ts; en producción no existe y lo revisa
 * env-check): con `window.__cuentasQuietas`, las cuentas no corren, como con el puntero encima. Lo prenden las capturas
 * (CAPTURAS=1) en cada página, para que la foto no corra contra los 6 u 8 s del aviso, y lo apagan para dejarlo irse.
 */
export function cuentasQuietas(): boolean {
  return process.env.NEXT_PUBLIC_E2E === '1' && typeof window !== 'undefined' && (window as Window & { __cuentasQuietas?: boolean }).__cuentasQuietas === true;
}

/** Corre la cuenta mientras el interruptor esté apagado y la para (con lo que le queda) mientras esté prendido. */
function conInterruptor(correr: () => () => void): () => void {
  let parar: (() => void) | null = null;
  const mirar = () => {
    if (cuentasQuietas()) {
      parar?.();
      parar = null;
    } else parar ??= correr();
  };
  mirar();
  window.addEventListener(CUENTAS_QUIETAS, mirar);
  return () => {
    window.removeEventListener(CUENTAS_QUIETAS, mirar);
    parar?.();
  };
}
