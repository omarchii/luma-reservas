import { and, eq, gt, lte } from 'drizzle-orm';
import type { Db } from '@/db';
import { scheduleVersion, systemState } from '@/db/schema';
import { addDays, studioDate } from '@/lib/booking/time';
import { readState, writeState, type StateKey } from '@/lib/system-state';
import { DispatchUncertainError, getPublisher, type Publisher } from './providers';
import { lastDone, refreshPublication, running } from './service';

/*
 * Reconstruir la web sin publicar (plan de la 2b, rama 2, decisión 9): al guardar un paquete, un turno del horario o un
 * texto de Términos o Privacidad, y el día en que empieza un cambio del horario guardado antes. Se pide con la publicación
 * vigente: la web vuelve a pedir `?publicacion=N`, recibe la misma foto y `clases`, `paquetes` y `textos` al momento. No se
 * crea publicación.
 */

/** Cada cuánto el reloj vuelve a pedir una reconstrucción que quedó pendiente. */
export const REINTENTO_MS = 5 * 60_000;

export type Reconstruccion = { estado: 'pedida'; numero: number } | { estado: 'sin_publicacion' } | { estado: 'pendiente' } | { estado: 'fallo' };

const PENDIENTE: StateKey = 'web.reconstruir_pendiente';
const REVISADO: StateKey = 'web.horario_revisado';

const quedaPendiente = (db: Db, now: Date) => writeState(db, PENDIENTE, now.toISOString());
// `system_state.value` no acepta null: lo que ya salió se borra.
const yaNoPendiente = (db: Db) => db.delete(systemState).where(eq(systemState.key, PENDIENTE));

/**
 * Pide a GitHub reconstruir la web. **Nunca lanza**: lo que se guardó ya se guardó.
 * - Sin publicación lista todavía: no hay qué reconstruir (la primera publicación ya los lleva).
 * - Con una publicación en curso: no se pide. En GitHub, la corrida nueva reemplazaría a la que espera turno y esa
 *   publicación se quedaría sin terminar. Queda pendiente: el reloj la pide cuando termine.
 * - Si GitHub falla (o falta la configuración): se anota en el registro y queda pendiente.
 * `publisher` es una función para que un error al armarlo (`publisherFromEnv`) también caiga aquí.
 */
export async function pedirReconstruccion(db: Db, now: Date, publisher: () => Publisher = getPublisher): Promise<Reconstruccion> {
  try {
    const p = publisher();
    // Una publicación que ya terminó en GitHub pero nadie ha visto el panel se pone al día primero (como al publicar).
    await refreshPublication(db, p).catch((err: unknown) => console.error('[web] no se pudo revisar la publicación en curso', err));
    if (await running(db)) {
      await quedaPendiente(db, now);
      return { estado: 'pendiente' };
    }
    const vigente = await lastDone(db);
    if (!vigente) {
      await yaNoPendiente(db);
      return { estado: 'sin_publicacion' };
    }
    try {
      await p.dispatch(vigente.numero);
    } catch (err) {
      // GitHub pudo haberla aceptado: se da por pedida.
      if (!(err instanceof DispatchUncertainError)) throw err;
    }
    await yaNoPendiente(db);
    return { estado: 'pedida', numero: vigente.numero };
  } catch (err) {
    console.error('[web] no se pudo pedir que se reconstruya la página', err);
    try {
      await quedaPendiente(db, now);
    } catch (e) {
      console.error('[web] tampoco se pudo anotar como pendiente', e);
    }
    return { estado: 'fallo' };
  }
}

/**
 * Paso del reloj. Una vez por día de Cancún revisa si empieza hoy una versión del horario (desde el último día revisado,
 * o ayer la primera vez: si el servidor estuvo apagado, no se pierde ninguno) y, si sí, pide reconstruir. Si quedó una
 * pendiente, la vuelve a pedir cada `REINTENTO_MS`. Devuelve 1 si la pidió.
 */
export async function reconstruirWebSiToca(db: Db, now: Date, publisher: () => Publisher = getPublisher): Promise<number> {
  const hoy = studioDate(now);
  const revisado = await readState<string>(db, REVISADO);
  let toca = false;
  if (revisado !== hoy) {
    const [empieza] = await db
      .select({ id: scheduleVersion.id })
      .from(scheduleVersion)
      .where(and(gt(scheduleVersion.desde, revisado ?? addDays(hoy, -1)), lte(scheduleVersion.desde, hoy)))
      .limit(1);
    toca = empieza !== undefined;
    await writeState(db, REVISADO, hoy);
  }
  if (!toca) {
    const intento = await readState<string>(db, PENDIENTE);
    toca = intento !== null && now.getTime() - new Date(intento).getTime() >= REINTENTO_MS;
  }
  if (!toca) return 0;
  return (await pedirReconstruccion(db, now, publisher)).estado === 'pedida' ? 1 : 0;
}
