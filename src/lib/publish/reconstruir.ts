import { and, eq, gt, lte } from 'drizzle-orm';
import type { Db } from '@/db';
import { scheduleVersion, systemState } from '@/db/schema';
import { addDays, studioDate } from '@/lib/booking/time';
import { readState, writeState, type StateKey } from '@/lib/system-state';
import { DispatchUncertainError, getPublisher, type Publisher } from './providers';
import { lastDone, refreshPublication, running } from './service';

/*
 * Reconstruir la web sin publicar (plan de la 2b, rama 2, decisión 9): al guardar un paquete, un turno del horario o un
 * texto de Términos o Privacidad, y el día en que un cambio del horario guardado antes entra a los próximos 7 días (la web
 * enseña el horario como la app de la alumna: `clasesDeLaWeb`). Se pide con la publicación
 * vigente: la web vuelve a pedir `?publicacion=N`, recibe la misma foto y `clases`, `paquetes` y `textos` al momento. No se
 * crea publicación.
 */

/** Cada cuánto el reloj vuelve a pedir una reconstrucción que quedó pendiente. */
export const REINTENTO_MS = 5 * 60_000;
/**
 * Guardadas seguidas (acomodar cinco paquetes) se juntan (M-4 de la revisión de la 2.6): la primera pide ya; las que
 * llegan antes de que pase este tiempo desde el último pedido que salió dejan uno pendiente que el reloj pide al cerrarse.
 * Cada corrida que termina deja un commit de `sistema.json` en la web.
 */
export const JUNTAR_MS = 60_000;

export type Reconstruccion =
  | { estado: 'pedida'; numero: number }
  | { estado: 'sin_publicacion' }
  | { estado: 'pendiente' }
  | { estado: 'fallo' }
  /** Se juntó con un pedido de hace menos de `JUNTAR_MS`: queda pendiente para el reloj. */
  | { estado: 'junta' };

const PENDIENTE: StateKey = 'web.reconstruir_pendiente';
const REVISADO: StateKey = 'web.horario_revisado';
const RECONSTRUIDA: StateKey = 'web.reconstruida';

const quedaPendiente = (db: Db, now: Date) => writeState(db, PENDIENTE, now.toISOString());
// `system_state.value` no acepta null: lo que ya salió se borra.
const yaNoPendiente = (db: Db) => db.delete(systemState).where(eq(systemState.key, PENDIENTE));
/**
 * Después de pedir, se borra el pendiente solo si sigue siendo el que se leyó antes (revisión de calidad de la 2.7, N-A):
 * uno que una guardada anotó mientras el pedido iba a GitHub se queda para el reloj.
 */
const yaSalio = (db: Db, leido: string | null) =>
  leido === null ? undefined : db.delete(systemState).where(and(eq(systemState.key, PENDIENTE), eq(systemState.value, leido)));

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
    const leido = await readState<string>(db, PENDIENTE);
    try {
      await p.dispatch(vigente.numero);
    } catch (err) {
      // GitHub pudo haberla aceptado: se da por pedida.
      if (!(err instanceof DispatchUncertainError)) throw err;
    }
    await yaSalio(db, leido);
    await writeState(db, RECONSTRUIDA, now.toISOString());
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
 * La que piden las acciones al guardar (`conLaWeb`). Si el último pedido que salió fue hace menos de `JUNTAR_MS`, no pide:
 * deja una pendiente que el reloj pide al cerrarse ese minuto (y lee entonces todo lo guardado). Si ya había una pendiente
 * (GitHub falló o hay una publicación en curso), la deja como está. Lo demás, como `pedirReconstruccion`. **Nunca lanza.**
 */
export async function reconstruirAlGuardar(db: Db, now: Date, publisher: () => Publisher = getPublisher): Promise<Reconstruccion> {
  try {
    const ultima = new Date((await readState<string>(db, RECONSTRUIDA)) ?? NaN).getTime();
    const hace = now.getTime() - ultima;
    if (hace >= 0 && hace < JUNTAR_MS) {
      // El reloj pide un pendiente cuando pasaron `REINTENTO_MS` desde su fecha: esta hace que sea al cerrarse el minuto.
      if ((await readState(db, PENDIENTE)) === null) await writeState(db, PENDIENTE, new Date(ultima + JUNTAR_MS - REINTENTO_MS).toISOString());
      return { estado: 'junta' };
    }
  } catch (err) {
    console.error('[web] no se pudo revisar cuándo se pidió la última reconstrucción', err);
  }
  return pedirReconstruccion(db, now, publisher);
}

/**
 * Si guardar el horario de siempre desde `desde` cambia lo que enseña la web: empieza a más tardar dentro de 6 días (la
 * ventana de `clasesDeLaWeb`, como la app), también al borrar una versión que venía o deshacer un cambio (N-1 de la
 * revisión de la 2.6). Lo que empieza después lo pide el reloj el día que entra (`reconstruirWebSiToca`).
 */
export const horarioSaleEnLaWeb = (desde: string, now: Date) => desde <= addDays(studioDate(now), 6);

/**
 * Paso del reloj. Una vez por día de Cancún revisa si una versión del horario entra hoy a los próximos 7 días, es decir,
 * si empieza dentro de 6 (`desde` en `(revisado+6, hoy+6]`; la primera vez, desde ayer: si el servidor estuvo apagado, no
 * se pierde ninguna), y si sí, pide reconstruir: una sola vez por cambio. Si quedó una pendiente, la vuelve a pedir cada
 * `REINTENTO_MS`. Devuelve 1 si la pidió.
 */
export async function reconstruirWebSiToca(db: Db, now: Date, publisher: () => Publisher = getPublisher): Promise<number> {
  const hoy = studioDate(now);
  const revisado = await readState<string>(db, REVISADO);
  if (revisado !== hoy) {
    const [entra] = await db
      .select({ id: scheduleVersion.id })
      .from(scheduleVersion)
      .where(and(gt(scheduleVersion.desde, addDays(revisado ?? addDays(hoy, -1), 6)), lte(scheduleVersion.desde, addDays(hoy, 6))))
      .limit(1);
    if (entra === undefined) {
      await writeState(db, REVISADO, hoy);
    } else {
      // El día se da por revisado hasta que el pedido quedó hecho o anotado como pendiente: si el proceso se reinicia en
      // medio, el siguiente paso lo vuelve a encontrar.
      const r = await pedirReconstruccion(db, now, publisher);
      await writeState(db, REVISADO, hoy);
      return r.estado === 'pedida' ? 1 : 0;
    }
  }
  const intento = await readState<string>(db, PENDIENTE);
  if (intento === null) return 0;
  const desde = new Date(intento).getTime();
  // Una fecha ilegible no debe atorarla: se pide ya.
  if (!Number.isNaN(desde) && now.getTime() - desde < REINTENTO_MS) return 0;
  return (await pedirReconstruccion(db, now, publisher)).estado === 'pedida' ? 1 : 0;
}
