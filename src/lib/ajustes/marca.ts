import { createHash } from 'node:crypto';
import { ConflictError } from '@/lib/errors';

/*
 * «Dos personas a la vez» (decisión 13 del plan de la 2b): cada pieza que se lee para editar trae su marca (la huella de
 * su valor). Al guardar se manda la marca de lo que se vio; si ya no es la de ahora, no se guarda y se devuelve lo de ahora.
 * Pieza por pieza: un cambio a otro turno o a otra regla no estorba.
 */

export const MIENTRAS_LO_VEIAS = 'Alguien cambió esto mientras lo veías.';

/**
 * El valor con las llaves en orden (y las fechas como texto ISO), para que la huella no dependa del orden. Un `Map` o un
 * `Set` se volvería `{}` en el JSON (dos distintos con la misma marca): se rechaza; se manda como arreglo.
 */
function ordenado(v: unknown): unknown {
  if (v instanceof Map || v instanceof Set) throw new TypeError('marcaDe: un Map o un Set no tiene marca; mándalo como arreglo.');
  if (v instanceof Date) return v.toISOString();
  if (Array.isArray(v)) return v.map(ordenado);
  if (v !== null && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    return Object.fromEntries(
      Object.keys(o)
        .sort()
        .filter((k) => o[k] !== undefined)
        .map((k) => [k, ordenado(o[k])]),
    );
  }
  return v;
}

/** La marca de un valor: sha-256 de su JSON con las llaves en orden. */
export function marcaDe(valor: unknown): string {
  return createHash('sha256')
    .update(JSON.stringify(ordenado(valor) ?? null))
    .digest('hex');
}

/**
 * Lo que se guardaba cambió desde que se leyó. `actual`: lo de ahora, con su marca nueva, para enseñarlo sin recargar.
 * `mensaje`: el del choque, si tiene uno propio («Alguien más ya lo sacó de uso.»).
 */
export class CambioMientrasError extends ConflictError {
  constructor(
    readonly actual: unknown,
    mensaje: string = MIENTRAS_LO_VEIAS,
  ) {
    super(mensaje);
    this.name = 'CambioMientrasError';
  }
}
