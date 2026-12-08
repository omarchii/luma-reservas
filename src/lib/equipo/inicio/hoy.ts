import { cache } from 'react';
import type { DbOrTx } from '@/db';
import { studioDate } from '@/lib/booking/time';
import type { Equipo } from '../acceso';
import { diaParaEquipo, type ClaseEquipo } from '../dia';

/**
 * Lo que varias piezas del Inicio leen igual se lee una sola vez por petición. `cache` de React da el mismo `Map` en
 * toda la petición (cada pieza en su `Suspense` incluida); fuera de una petición (las pruebas) da uno nuevo cada vez,
 * así que no guarda nada. «Intentar de nuevo» es otra petición: vuelve a leer.
 */
const cajas = cache(() => new Map<string, Promise<unknown>>());

export function unaVez<T>(clave: string, leer: () => Promise<T>): Promise<T> {
  const m = cajas();
  if (!m.has(clave)) m.set(clave, leer());
  return m.get(clave) as Promise<T>;
}

/** Las clases de hoy que esta persona puede ver, sin marcas. */
export function clasesDeHoy(db: DbOrTx, e: Equipo, now: Date): Promise<ClaseEquipo[]> {
  const hoy = studioDate(now);
  return unaVez(`dia:${e.id}:${hoy}`, () => diaParaEquipo(db, e, hoy, now, { sinMarcas: true }));
}
