import type { ActionResult } from '@/lib/action-result';

/*
 * Lo que la pantalla sabe de algo que pidió al servidor. Puro: lo usa `useLectura` y se prueba sin navegador. La clave
 * dice qué se pidió (la clase, la alumna, el intento): una respuesta vieja no pisa la de ahora.
 */
export type EstadoLectura<T> = { tipo: 'cargando' } | { tipo: 'lista'; datos: T } | { tipo: 'error'; mensaje: string };
export type Leida<T> = { clave: string; r: ActionResult<T> };

export function estadoDeLectura<T>(clave: string | null, leida: Leida<T> | null): EstadoLectura<T> | null {
  if (clave === null) return null;
  if (!leida || leida.clave !== clave) return { tipo: 'cargando' };
  return leida.r.ok ? { tipo: 'lista', datos: leida.r.data } : { tipo: 'error', mensaje: leida.r.message };
}
