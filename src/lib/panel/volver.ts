import { safeNext } from '@/lib/safe-next';

/**
 * La ruta de la página del panel que se pidió: el proxy la pone en cada petición del panel (pisa la del navegador). Una acción
 * va por POST a la dirección de su página, así que con ella la acción que no halla sesión manda a Entrar con su `volver`.
 */
export const PANEL_PATH_HEADER = 'x-panel-ruta';

/** Entrar, con `volver` si la ruta es del panel (la misma regla que aplica Entrar, safeNext). */
export function entrarCon(ruta: string | null | undefined): string {
  if (!ruta || safeNext(ruta) !== ruta) return '/entrar';
  return `/entrar?${new URLSearchParams({ volver: ruta })}`;
}
