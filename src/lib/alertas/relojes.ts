import type { Db } from '@/db';
import { readState } from '@/lib/system-state';
import { conTope, faltaPorAvisar } from './cuenta';

/** Un reloj corre cada minuto; con más de esto sin correr, está parado. */
export const PARADO_MS = 10 * 60_000;
/** Recién arrancado, la primera vuelta puede no haber terminado de anotarse. Los relojes corren al arrancar: sobra. */
export const ARRANQUE_MS = 3 * 60_000;
const TOPE_BASE_MS = 10_000;

/** Qué parte está mal: un reloj, la base, o una falla que no se pudo avisar por correo. */
export type Parte = 'reservas' | 'pagos' | 'base' | 'avisos';
export type EstadoRelojes = { ok: true } | { ok: false; falla: Parte[] };

/** Donde corren los relojes (la misma condición de `src/instrumentation.ts`): en producción, o en local con RELOJ=1. */
export const relojesEncendidos = (env: Record<string, string | undefined> = process.env) => env.NODE_ENV === 'production' || env.RELOJ === '1';

/** `arriba`: cuánto lleva encendido este proceso, en milisegundos. Nunca lanza. */
export async function revisarRelojes(db: Db, o: { ahora: Date; encendidos: boolean; arriba: number; tope?: number }): Promise<EstadoRelojes> {
  try {
    return await conTope(revisar(db, o), o.tope ?? TOPE_BASE_MS);
  } catch {
    return { ok: false, falla: ['base'] };
  }
}

async function revisar(db: Db, o: { ahora: Date; encendidos: boolean; arriba: number }): Promise<EstadoRelojes> {
  const falla: Parte[] = [];
  for (const parte of ['reservas', 'pagos'] as const) {
    const ultimo = await readState<unknown>(db, `${parte}.reloj`);
    const hace = o.ahora.getTime() - (typeof ultimo === 'string' ? Date.parse(ultimo) : NaN);
    // NaN (nunca corrió, o no es una fecha) cuenta como parado.
    if (o.encendidos && o.arriba >= ARRANQUE_MS && !(hace < PARADO_MS)) falla.push(parte);
  }
  if (await faltaPorAvisar(db, o.ahora)) falla.push('avisos');
  return falla.length === 0 ? { ok: true } : { ok: false, falla };
}
