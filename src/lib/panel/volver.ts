import { safeNext } from '@/lib/safe-next';

/**
 * La ruta de la página del panel que se pidió: el proxy la pone en cada petición del panel (pisa la del navegador). Una acción
 * va por POST a la dirección de su página, así que con ella la acción que no halla sesión manda a Entrar con su `volver`.
 */
export const PANEL_PATH_HEADER = 'x-panel-ruta';

/**
 * Entrar sabe que llegó porque la sesión se cerró (bloque 12, ELECCIONES-P12: «Tu sesión se cerró. Entra para seguir.»). Solo
 * la pone quien sabe que había sesión: la acción o la página que no la halló, o el panel cuando el servidor dice que ya no
 * vale. El proxy no: sin la cookie no se sabe si alguna vez hubo sesión. Cerrar sesión tampoco: quería salir.
 */
export const SESION_CERRADA = { param: 'sesion', valor: 'cerrada' } as const;

/** Entrar, con `volver` si la ruta es del panel (la misma regla que aplica Entrar, safeNext); con `cerrada`, con su marca. */
export function entrarCon(ruta: string | null | undefined, { cerrada = false }: { cerrada?: boolean } = {}): string {
  const q = new URLSearchParams();
  if (ruta && safeNext(ruta) === ruta) q.set('volver', ruta);
  if (cerrada) q.set(SESION_CERRADA.param, SESION_CERRADA.valor);
  const s = q.toString();
  return s ? `/entrar?${s}` : '/entrar';
}
