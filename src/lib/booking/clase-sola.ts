import type { ClassRow } from './core';

/*
 * Abrir una sola clase antes que su día (crítica 1, F1; spec §4). Puro: lo usan el servidor (`abrir-dias.ts`, con la clase
 * bloqueada) y la lectura del día y de la semana (`cerrable`, `equipo/dia.ts` y `equipo/semana.ts`), con la misma regla.
 */

/** La lista de espera que cuenta: quien espera o tiene un lugar ofrecido. La vencida y la retirada, no (spec §4). */
export const ESPERA_ACTIVA = ['esperando', 'ofrecida'];

type LaClase = Pick<ClassRow, 'status' | 'startsAt' | 'abiertaSolaAt'>;
/** `diaVisible`: las alumnas ya ven su día (`veLaAlumna`). */
type Cuando = { now: Date; diaVisible: boolean };

export type NoSeAbre = 'cancelada' | 'empezo' | 'dia_abierto' | 'ya_abierta';
export type NoSeCierra = 'cancelada' | 'empezo' | 'dia_abierto' | 'ya_cerrada' | 'con_alumnas';

function enPieYSinVer(c: LaClase, { now, diaVisible }: Cuando): 'cancelada' | 'empezo' | 'dia_abierto' | null {
  if (c.status !== 'programada') return 'cancelada';
  if (now.getTime() >= c.startsAt.getTime()) return 'empezo';
  return diaVisible ? 'dia_abierto' : null;
}

/** Por qué no se abre sola; `null`: se puede. `ya_abierta` no es un error: un doble toque contesta «Listo». */
export function porQueNoSeAbre(c: LaClase, cuando: Cuando): NoSeAbre | null {
  return enPieYSinVer(c, cuando) ?? (c.abiertaSolaAt !== null ? 'ya_abierta' : null);
}

/**
 * Por qué no se vuelve a cerrar; `null`: se puede. Con reservas en pie (`reservada`, `tomada` o `falta`) o con alguien activo
 * en la lista de espera, no: la misma regla que al cancelar una clase (aprobada por texto el 2026-12-15). `ya_cerrada` no es
 * un error.
 */
export function porQueNoSeCierra(c: LaClase, cuando: Cuando & { reservasEnPie: number; enEspera: number }): NoSeCierra | null {
  const no = enPieYSinVer(c, cuando);
  if (no) return no;
  if (c.abiertaSolaAt === null) return 'ya_cerrada';
  return cuando.reservasEnPie > 0 || cuando.enEspera > 0 ? 'con_alumnas' : null;
}
