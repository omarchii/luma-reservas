import { useCallback, useEffect, useRef } from 'react';

/*
 * El tope de las acciones que empiezan o repiten un cobro («Continuar», «Comprar», «Comprar otro igual», «Seguir con el lugar 4»,
 * «Intentar otra vez», «Empezar otra vez»): si no contestan, la página entera dice cómo quedó.
 */

/** En el servidor encadenan varias llamadas a la pasarela de hasta 10 s cada una. */
export const ACCION_TOPE_MS = 60_000;
/**
 * Una consulta que no contesta en esto cuenta como `sin_respuesta`, para que no detenga a las demás. Más que lo que el servidor
 * puede tardar de verdad: `consultarVencido` pregunta y cancela, dos llamadas de hasta 10 s cada una (`conTope`).
 */
export const CONSULTA_TOPE_MS = 25_000;
/** Tras el tope, la página se recarga sola a lo más una vez en este tiempo. */
export const RECARGA_CADA_MS = 120_000;

/** Lo que conteste, o `tope` si no contestó en `ms` (si contesta después, ya no cuenta). */
export function oTope<T>(p: Promise<T>, ms: number): Promise<T | 'tope'> {
  let reloj: ReturnType<typeof setTimeout> | undefined;
  const tope = new Promise<'tope'>((r) => {
    reloj = setTimeout(() => r('tope'), ms);
  });
  return Promise.race([p, tope]).finally(() => clearTimeout(reloj));
}

/** Cuántas de esas acciones, y las de `enVueloDe`, están esperando respuesta. */
let enCurso = 0;
/** Con una en curso, una consulta que no contesta quizá solo está formada detrás: la página no se recarga por ella. */
export const hayAccionEnCurso = (): boolean => enCurso > 0;

/**
 * Cuenta una acción del horario que no es de la compra (reservar, anotarse, tomar o cambiar su lugar) mientras espera respuesta:
 * la página no se recarga encima de ella. Pasado `ACCION_TOPE_MS` ya no cuenta: si las dos se colgaron, solo recargar las suelta.
 */
export function enVueloDe<T>(accion: Promise<T>): Promise<T> {
  enCurso += 1;
  void oTope(accion, ACCION_TOPE_MS)
    .catch(() => undefined)
    .finally(() => {
      enCurso -= 1;
    });
  return accion;
}

/**
 * Si la página puede recargarse sola tras una consulta colgada: a lo más una vez cada `RECARGA_CADA_MS` por compra. Se apunta en
 * `sessionStorage`, que sobrevive a la recarga; sin él, no: no sabría parar.
 */
export function puedeRecargar(saleId: string): boolean {
  const clave = `luma-compra-recarga-${saleId}`;
  try {
    const antes = Number(sessionStorage.getItem(clave));
    if (antes && Math.abs(Date.now() - antes) < RECARGA_CADA_MS) return false;
    sessionStorage.setItem(clave, String(Date.now()));
    return true;
  } catch {
    return false;
  }
}

/**
 * Lo que contestó la acción, o `recarga` si no contestó en `ACCION_TOPE_MS` (`alTope` recarga la página). El botón no vuelve: otro
 * toque se quedaría formado detrás de la colgada. Repetirla tras recargar no abre otra compra ni otro cobro (`empezar.ts`: la
 * misma compra abierta, con el mismo pago como clave).
 */
export async function conTopeDeAccion<T>(accion: Promise<T>, alTope: () => void): Promise<T | 'recarga'> {
  enCurso += 1;
  const r = await oTope(accion, ACCION_TOPE_MS).finally(() => {
    enCurso -= 1;
  });
  if (r !== 'tope') return r;
  alTope();
  return 'recarga';
}

export type ConTope = <T>(accion: Promise<T>) => Promise<T | 'recarga'>;

/**
 * `conTopeDeAccion` para una entrada a la compra (en Pago, el motor): sin señal, recarga cuando vuelve. Si ella ya salió a otra
 * página, da `recarga` sin recargar: la respuesta tardía no la saca de ahí. Si la compra nació, sigue abierta en su cuenta.
 */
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
    async (accion) => {
      const r = await conTopeDeAccion(accion, () => {
        if (!puesta.current) return;
        // Sin señal, recargar trae la página de error del navegador.
        if (navigator.onLine !== false) return window.location.reload();
        alVolver.current = () => window.location.reload();
        window.addEventListener('online', alVolver.current);
      });
      return puesta.current ? r : 'recarga';
    },
    [],
  );
}
