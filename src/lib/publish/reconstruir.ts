import { and, eq, gt, lte } from 'drizzle-orm';
import type { Db } from '@/db';
import { scheduleVersion, systemState } from '@/db/schema';
import { addDays, studioDate } from '@/lib/booking/time';
import { readState, writeState, type StateKey } from '@/lib/system-state';
import { DispatchUncertainError, getPublisher, type Publisher, type RunCheck } from './providers';
import { lastDone, refreshPublication, running, TOTAL_TIMEOUT_MS } from './service';

/*
 * Reconstruir la web sin publicar (plan de la 2b, rama 2, decisión 9): al guardar un paquete, un turno del horario o un
 * texto de Términos o Privacidad, y el día en que un cambio del horario guardado antes entra a los próximos 7 días (la web
 * enseña el horario como la app de la alumna: `clasesDeLaWeb`). Se pide con la publicación
 * vigente: la web vuelve a pedir `?publicacion=N`, recibe la misma foto y `clases`, `paquetes` y `textos` al momento. No se
 * crea publicación. Unos minutos después, el reloj revisa cómo terminó la corrida y, si falló, la vuelve a pedir; el panel
 * lo lee con `estadoWeb` (caso 7 de Fable de la 2b, usuario 2026-12-08).
 */

/** Cada cuánto el reloj vuelve a pedir una reconstrucción que quedó pendiente. */
export const REINTENTO_MS = 5 * 60_000;
/**
 * Guardadas seguidas (acomodar cinco paquetes) se juntan (M-4 de la revisión de la 2.6): la primera pide ya; las que
 * llegan antes de que pase este tiempo desde el último pedido que salió dejan uno pendiente que el reloj pide al cerrarse.
 * Cada corrida que termina deja un commit de `sistema.json` en la web.
 */
export const JUNTAR_MS = 60_000;
/**
 * Cuánto después de pedir revisa el reloj cómo terminó la corrida (caso 7 de Fable, usuario 2026-12-08). El build de la
 * web (Astro y Cloudflare Pages) tarda unos minutos y su lectura del sistema intenta tres veces: a los 10 casi siempre ya
 * terminó y basta con preguntar una vez. Si sigue trabajando, se vuelve a preguntar en cada paso.
 */
export const REVISAR_MS = 10 * 60_000;
/** Si a los 30 minutos del pedido la corrida no termina (o no se puede preguntar), cuenta como fallida, como una publicación. */
export const REVISAR_PLAZO_MS = TOTAL_TIMEOUT_MS;
/**
 * Cuántas veces se vuelve a pedir el mismo cambio porque su corrida falló o no apareció. Con el tope agotado se anota en el
 * registro y se deja (el panel enseña que falló, `estadoWeb`): una falla que se repite no se arregla sola, y así no se
 * suma al riesgo aceptado del token vencido. Un cambio nuevo trae sus propios intentos.
 */
export const TOPE_REINTENTOS = 3;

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
const REVISAR: StateKey = 'web.reconstruir_revisar';
const REINTENTOS: StateKey = 'web.reconstruir_reintentos';
const REVISADA: StateKey = 'web.reconstruccion_revisada';

/** El último pedido que salió y falta revisar. `intentos`: cuántas veces se había vuelto a pedir este cambio. */
type PorRevisar = { numero: number; pedidaEn: string; runId: string | null; intentos: number };
/** Cómo terminó la última corrida revisada. */
type Revisada = { ok: boolean; en: string; detalle: string };
/** Para el aviso del panel (pantallas de Ajustes): si la última reconstrucción falló, cuándo, y si todavía se reintenta. */
export type EstadoWeb = { estado: 'bien' } | { estado: 'fallo'; en: string; reintentando: boolean };

/** Un cambio nuevo trae sus propios reintentos. */
const cambioNuevo = (db: Db) => db.delete(systemState).where(eq(systemState.key, REINTENTOS));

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
 * - Si GitHub no contesta a tiempo: queda pendiente para el siguiente paso del reloj (caso 7 de Fable).
 * - Si sale: queda para que el reloj revise, a los `REVISAR_MS`, cómo terminó su corrida (`revisarReconstruccion`).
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
    let runId: string | null;
    try {
      ({ runId } = await p.dispatch(vigente.numero));
    } catch (err) {
      if (!(err instanceof DispatchUncertainError)) throw err;
      // GitHub no contestó a tiempo: pudo no haberla recibido (caso 7 de Fable, usuario 2026-12-08). No se da por pedida:
      // queda pendiente con una fecha que el reloj ya cumple en su siguiente paso. Pedir dos veces es barato. Cuenta para
      // juntar las guardadas que siguen.
      console.error('[web] GitHub no contestó a tiempo al pedir reconstruir la página: el reloj la vuelve a pedir', err);
      await writeState(db, PENDIENTE, new Date(now.getTime() - REINTENTO_MS).toISOString());
      await writeState(db, RECONSTRUIDA, now.toISOString());
      return { estado: 'pendiente' };
    }
    await yaSalio(db, leido);
    await writeState(db, RECONSTRUIDA, now.toISOString());
    const intentos = (await readState<number>(db, REINTENTOS)) ?? 0;
    await writeState(db, REVISAR, { numero: vigente.numero, pedidaEn: now.toISOString(), runId, intentos } satisfies PorRevisar);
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
    await cambioNuevo(db);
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
      await cambioNuevo(db);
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

/**
 * Paso del reloj, antes de «web» (caso 7 de Fable, usuario 2026-12-08). A los `REVISAR_MS` del último pedido que salió
 * pregunta a GitHub cómo terminó su corrida, como «Publicar» (`Publisher.check`: por su número de corrida si GitHub lo dio;
 * si no, por su nombre entre las que empezaron desde el pedido, con el margen de relojes del publicador).
 * - Terminó bien: nada pendiente.
 * - Falló, no aparece, o no terminó (o no se pudo preguntar) en `REVISAR_PLAZO_MS`: queda pendiente para que el paso «web»
 *   la vuelva a pedir, hasta `TOPE_REINTENTOS` veces por cambio; después se anota en el registro y se deja.
 * Lo que encontró queda para el aviso del panel (`estadoWeb`). Devuelve 1 si revisó una corrida que terminó.
 */
export async function revisarReconstruccion(db: Db, now: Date, publisher: () => Publisher = getPublisher): Promise<number> {
  const r = await readState<PorRevisar>(db, REVISAR);
  if (r === null) return 0;
  const pedidaEn = new Date(r.pedidaEn);
  const hace = now.getTime() - pedidaEn.getTime();
  let detalle: string;
  if (Number.isNaN(hace)) {
    detalle = 'No se sabe cuándo se pidió';
  } else {
    if (hace < REVISAR_MS) return 0;
    let res: RunCheck | null;
    try {
      res = await publisher().check({ numero: r.numero, startedAt: pedidaEn, runId: r.runId }, now);
    } catch (err) {
      console.error('[web] no se pudo saber cómo terminó la reconstrucción de la página', err);
      res = null;
    }
    if (res?.state === 'done' && res.ok) {
      if (!(await revisado(db, r))) return 0;
      await writeState(db, REVISADA, { ok: true, en: now.toISOString(), detalle: res.detail } satisfies Revisada);
      await cambioNuevo(db);
      return 1;
    }
    if (res === null || res.state === 'running') {
      if (hace < REVISAR_PLAZO_MS) return 0;
      detalle = res === null ? 'No se pudo saber cómo terminó en 30 minutos' : 'La corrida no terminó en 30 minutos';
    } else {
      detalle = res.state === 'done' ? res.detail : 'GitHub no tiene una corrida de este pedido';
    }
  }
  if (!(await revisado(db, r))) return 0;
  await writeState(db, REVISADA, { ok: false, en: now.toISOString(), detalle } satisfies Revisada);
  if (r.intentos >= TOPE_REINTENTOS) {
    console.error(`[web] la página no se pudo reconstruir después de ${r.intentos + 1} pedidos; se deja: ${detalle}`);
    return 1;
  }
  console.error(`[web] la reconstrucción de la página no salió; se vuelve a pedir: ${detalle}`);
  await writeState(db, REINTENTOS, r.intentos + 1);
  // Con una fecha que el paso «web» ya cumple: la pide en este mismo paso del reloj.
  await writeState(db, PENDIENTE, new Date(now.getTime() - REINTENTO_MS).toISOString());
  return 1;
}

/**
 * Se borra lo que había que revisar solo si sigue siendo lo que se leyó: si otro pedido salió mientras se preguntaba,
 * se revisa ese (lleva todo lo guardado) y este no se vuelve a pedir.
 */
async function revisado(db: Db, r: PorRevisar) {
  const quitado = await db
    .delete(systemState)
    .where(and(eq(systemState.key, REVISAR), eq(systemState.value, r)))
    .returning({ key: systemState.key });
  return quitado.length > 0;
}

/** Para el aviso del panel (pantallas de Ajustes): si la última reconstrucción que se revisó falló y si se sigue intentando. */
export async function estadoWeb(db: Db): Promise<EstadoWeb> {
  const u = await readState<Revisada>(db, REVISADA);
  if (u === null || u.ok) return { estado: 'bien' };
  const reintentando = (await readState(db, PENDIENTE)) !== null || (await readState(db, REVISAR)) !== null;
  return { estado: 'fallo', en: u.en, reintentando };
}
