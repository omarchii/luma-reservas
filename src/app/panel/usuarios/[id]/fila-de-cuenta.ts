import { avisarListo } from '@/components/panel/listo';
import { dismissUndo } from '@/components/kit/undo-toast';
import type { ActionResult } from '@/lib/action-result';

/*
 * La fila de una cuenta: sus permisos y su puesto se guardan uno después del otro, y un «Deshacer» de antes de cambiarle el
 * puesto ya no hace nada (regresaría un permiso del puesto anterior encima de los del nuevo). Vive fuera de React, por
 * cuenta: el aviso dura 7 s y sigue ahí aunque se cierre la cuenta y se vuelva a abrir.
 */

type Fila = { cola: Promise<unknown>; vuelta: number; avisos: Set<string>; puesto?: string | null };
const filas = new Map<string, Fila>();

function filaDe(cuenta: string): Fila {
  let f = filas.get(cuenta);
  if (!f) filas.set(cuenta, (f = { cola: Promise.resolve(), vuelta: 0, avisos: new Set() }));
  return f;
}

/** Lo que dice un «Deshacer» que se alcanzó a tocar después de cambiarle el puesto, o de regresarla a lo de su puesto. */
export const YA_CAMBIO_SU_PUESTO = 'Sus permisos cambiaron. Esto ya no se puede deshacer.';

/** En qué vuelta va la cuenta: sube con `cerrarDeshacer`. Lo que se pide en una vuelta no se guarda en otra. */
export const vueltaDe = (cuenta: string) => filaDe(cuenta).vuelta;

/** Corre algo cuando termina lo de antes de esa cuenta. Si mientras esperaba le cambiaron el puesto, no corre (`YA_CAMBIO_SU_PUESTO`).
 * Con `vuelta` en null corre siempre: «Su puesto» no depende de lo de antes («Regresar a lo de su puesto», en camino, también
 * cambia de vuelta). */
export function enFila<T>(cuenta: string, correr: () => Promise<ActionResult<T> | null>, vuelta: number | null = vueltaDe(cuenta)): Promise<ActionResult<T> | null> {
  const f = filaDe(cuenta);
  const turno = f.cola.then(() => (vuelta === null || f.vuelta === vuelta ? correr() : ({ ok: false, message: YA_CAMBIO_SU_PUESTO } as const)));
  f.cola = turno.catch(() => undefined);
  return turno;
}

/** «Listo» con un «Deshacer» que deja de valer en cuanto la cuenta cambia de puesto. `deshacer` recibe la vuelta en que nació. */
export function avisarConDeshacer<T>(cuenta: string, texto: string, deshacer: (vuelta: number) => Promise<ActionResult<T>>, hecho?: (data: T) => string): void {
  const f = filaDe(cuenta);
  const { vuelta } = f;
  const id = avisarListo<T>(texto, async () => (f.vuelta === vuelta ? deshacer(vuelta) : { ok: false, message: YA_CAMBIO_SU_PUESTO }), hecho);
  if (id) f.avisos.add(id);
}

/** Quita los «Deshacer» vivos de una cuenta y hace que ya no hagan nada. Se llama al guardarse «Su puesto» (o al regresar a lo de su puesto). */
export function cerrarDeshacer(cuenta: string): void {
  const f = filaDe(cuenta);
  f.vuelta += 1;
  for (const id of f.avisos) dismissUndo(id);
  f.avisos.clear();
}

/** El puesto con que se ve la cuenta ahora. Si es otro que el de antes (lo cambiaron aquí, en otra pestaña u otra persona), cierra sus «Deshacer». */
export function alVerPuesto(cuenta: string, puesto: string | null): void {
  const f = filaDe(cuenta);
  if (f.puesto !== undefined && f.puesto !== puesto) cerrarDeshacer(cuenta);
  f.puesto = puesto;
}
