import { useCallback, useEffect, useRef } from 'react';

/*
 * El tope de las acciones que empiezan o repiten un cobro («Continuar», «Comprar», «Comprar otro igual», «Seguir con el lugar 4»,
 * «Intentar otra vez», «Empezar otra vez»): si no contestan, la página entera dice cómo quedó.
 */

/** En el servidor encadenan varias llamadas a la pasarela de hasta 10 s cada una. */
export const ACCION_TOPE_MS = 60_000;

/** Lo que conteste, o `tope` si no contestó en `ms` (si contesta después, ya no cuenta). */
export function oTope<T>(p: Promise<T>, ms: number): Promise<T | 'tope'> {
  let reloj: ReturnType<typeof setTimeout> | undefined;
  const tope = new Promise<'tope'>((r) => {
    reloj = setTimeout(() => r('tope'), ms);
  });
  return Promise.race([p, tope]).finally(() => clearTimeout(reloj));
}

/**
 * Lo que contestó la acción, o `recarga` si no contestó en `ACCION_TOPE_MS` (`alTope` recarga la página). El botón no vuelve: otro
 * toque se quedaría formado detrás de la colgada. Repetirla tras recargar no abre otra compra ni otro cobro (`empezar.ts`: la
 * misma compra abierta, con el mismo pago como clave).
 */
export async function conTopeDeAccion<T>(accion: Promise<T>, alTope: () => void): Promise<T | 'recarga'> {
  const r = await oTope(accion, ACCION_TOPE_MS);
  if (r !== 'tope') return r;
  alTope();
  return 'recarga';
}

export type ConTope = <T>(accion: Promise<T>) => Promise<T | 'recarga'>;

/** `conTopeDeAccion` para una entrada a la compra (en Pago, el motor): sin señal, recarga cuando vuelve; ya en otra página, no. */
export function useTopeDeAccion(): ConTope {
  const puesta = useRef(false);
  const alVolver = useRef<(() => void) | null>(null);
  useEffect(() => {
    puesta.current = true;
    return () => {
      puesta.current = false;
      if (alVolver.current) window.removeEventListener('online', alVolver.current);
    };
  }, []);
  return useCallback(
    (accion) =>
      conTopeDeAccion(accion, () => {
        if (!puesta.current) return;
        // Sin señal, recargar trae la página de error del navegador.
        if (navigator.onLine !== false) return window.location.reload();
        alVolver.current = () => window.location.reload();
        window.addEventListener('online', alVolver.current);
      }),
    [],
  );
}
