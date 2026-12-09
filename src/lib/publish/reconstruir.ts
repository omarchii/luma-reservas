import { randomUUID } from 'node:crypto';
import { and, eq, gt, lte } from 'drizzle-orm';
import type { Db, DbOrTx } from '@/db';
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
/**
 * Si GitHub no contestó a tiempo (I-1 de la revisión del caso 7), no se sabe si la recibió: se busca su corrida por nombre
 * a los 3 minutos. Si la recibió, la corrida sale en su lista en segundos; 3 minutos dan margen a una API lenta. Si no
 * aparece, se vuelve a pedir, dentro del mismo tope.
 */
export const REVISAR_INCIERTO_MS = 3 * 60_000;
/**
 * Sin número de corrida, se busca por nombre entre las creadas desde 30 segundos antes del pedido (M-1 de la revisión del
 * caso 7): la reconstrucción se llama igual que la publicación, y una corrida de un pedido anterior no debe tomarse por
 * esta. El reloj del servidor va con NTP. Dos pedidos pueden salir con menos de 30 segundos entre ellos (un guardado
 * fuera del minuto de juntar y el paso del reloj que pide un pendiente, o la revisión que la vuelve a pedir): entonces la
 * búsqueda puede tomar la corrida del otro, que lleva casi lo mismo; si esa falla, se vuelve a pedir igual.
 */
export const MARGEN_RELOJES_MS = 30_000;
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
  /** GitHub no contestó a tiempo: el reloj busca su corrida a los `REVISAR_INCIERTO_MS` y, si no está, la vuelve a pedir. */
  | { estado: 'incierta'; numero: number }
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

/**
 * El último pedido que salió y falta revisar. `intentos`: cuántas veces se había vuelto a pedir este cambio; `cambio`, cuál
 * era (ver `Reintentos`). `incierto`: GitHub no contestó a tiempo, así que quizá no hay corrida.
 */
type PorRevisar = { numero: number; pedidaEn: string; runId: string | null; intentos: number; cambio: string | null; incierto?: true };
/** El cambio de ahora (cada guardado o cada horario que entra a la web es uno nuevo) y cuántas veces se volvió a pedir. */
type Reintentos = { cambio: string; intentos: number };
/** Cómo terminó la última corrida revisada. */
type Revisada = { ok: boolean; en: string; detalle: string };
/** Para el aviso del panel (pantallas de Ajustes): si la última reconstrucción falló, cuándo, y si todavía se reintenta. */
export type EstadoWeb = { estado: 'bien' } | { estado: 'fallo'; en: string; reintentando: boolean };

/**
 * Un cambio nuevo trae sus propios reintentos, con su propia marca (M-2 de la revisión del caso 7): si el reloj revisa a la
 * vez la corrida del cambio anterior, ve que la marca cambió y no le suma a este los intentos de aquel.
 */
const cambioNuevo = (db: Db) => writeState(db, REINTENTOS, { cambio: randomUUID(), intentos: 0 } satisfies Reintentos);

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
 * - Si sale: queda para que el reloj revise, a los `REVISAR_MS`, cómo terminó su corrida (`revisarReconstruccion`).
 * - Si GitHub no contesta a tiempo: igual, pero a los `REVISAR_INCIERTO_MS` y buscándola por nombre (caso 7 de Fable).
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
    // El cambio que lleva este pedido se lee antes de mandarlo: uno que llegue mientras va a GitHub trae su propio pedido.
    const r = await readState<Reintentos>(db, REINTENTOS);
    let runId: string | null = null;
    let incierto = false;
    try {
      ({ runId } = await p.dispatch(vigente.numero));
    } catch (err) {
      if (!(err instanceof DispatchUncertainError)) throw err;
      // GitHub no contestó a tiempo: pudo recibirla o no (caso 7 de Fable e I-1 de su revisión). No se vuelve a pedir a
      // ciegas, que duplicaría corridas mientras GitHub siga lento: el reloj la busca a los `REVISAR_INCIERTO_MS` y, si no
      // está, la vuelve a pedir dentro del tope. Cuenta para juntar las guardadas que siguen.
      console.error('[web] GitHub no contestó a tiempo al pedir reconstruir la página: el reloj revisa si llegó', err);
      incierto = true;
    }
    await yaSalio(db, leido);
    await writeState(db, RECONSTRUIDA, now.toISOString());
    const porRevisar: PorRevisar = { numero: vigente.numero, pedidaEn: now.toISOString(), runId, intentos: r?.intentos ?? 0, cambio: r?.cambio ?? null };
    await writeState(db, REVISAR, incierto ? { ...porRevisar, incierto: true } : porRevisar);
    return { estado: incierto ? 'incierta' : 'pedida', numero: vigente.numero };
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
      return salio(r);
    }
  }
  const intento = await readState<string>(db, PENDIENTE);
  if (intento === null) return 0;
  const desde = new Date(intento).getTime();
  // Una fecha ilegible no debe atorarla: se pide ya.
  if (!Number.isNaN(desde) && now.getTime() - desde < REINTENTO_MS) return 0;
  return salio(await pedirReconstruccion(db, now, publisher));
}

/** 1 si el pedido salió a GitHub (aunque no contestara a tiempo). */
const salio = (r: Reconstruccion) => (r.estado === 'pedida' || r.estado === 'incierta' ? 1 : 0);

/**
 * Paso del reloj, antes de «web» (caso 7 de Fable, usuario 2026-12-08). A los `REVISAR_MS` del último pedido que salió (a
 * los `REVISAR_INCIERTO_MS` si GitHub no contestó) pregunta a GitHub cómo terminó su corrida, como «Publicar»
 * (`Publisher.check`: por su número de corrida si GitHub lo dio; si no, por su nombre entre las creadas desde el pedido,
 * `MARGEN_RELOJES_MS`).
 * - Terminó bien: nada pendiente.
 * - Cancelada: GitHub la reemplazó por otra que llegó después (el workflow deja una sola en la fila: `concurrency` sin
 *   `cancel-in-progress`), así que no es un fallo (M-4 de la revisión). Se vuelve a pedir, sin enseñar fallo ni gastar un
 *   intento: pedir es barato y así la última corrida siempre lleva lo último guardado. Solo pasa si llega otra corrida.
 * - No aparece y GitHub no había contestado: quizá nunca la recibió. Se vuelve a pedir; el panel solo lo ve al agotar el tope.
 * - Falló, no aparece, o no terminó (o no se pudo preguntar) en `REVISAR_PLAZO_MS`: queda pendiente para que el paso «web»
 *   la vuelva a pedir, hasta `TOPE_REINTENTOS` veces por cambio; después se anota en el registro y se deja.
 * Si mientras tanto se guardó otra cosa (otro cambio), no se vuelve a pedir esta: el pedido de ese lleva todo.
 * Lo que encontró queda para el aviso del panel (`estadoWeb`). Devuelve 1 si revisó una corrida que terminó.
 */
export async function revisarReconstruccion(db: Db, now: Date, publisher: () => Publisher = getPublisher): Promise<number> {
  const r = await readState<PorRevisar>(db, REVISAR);
  if (r === null) return 0;
  const pedidaEn = new Date(r.pedidaEn);
  const hace = now.getTime() - pedidaEn.getTime();
  let fin: { como: 'bien' | 'cancelada' | 'no_llego' | 'fallo'; detalle: string };
  if (Number.isNaN(hace)) {
    fin = { como: 'fallo', detalle: 'No se sabe cuándo se pidió' };
  } else {
    if (hace < (r.incierto ? REVISAR_INCIERTO_MS : REVISAR_MS)) return 0;
    let res: RunCheck | null;
    try {
      res = await publisher().check({ numero: r.numero, startedAt: pedidaEn, runId: r.runId, margenMs: MARGEN_RELOJES_MS }, now);
    } catch (err) {
      console.error('[web] no se pudo saber cómo terminó la reconstrucción de la página', err);
      res = null;
    }
    if (res === null || res.state === 'running') {
      if (hace < REVISAR_PLAZO_MS) return 0;
      fin = { como: 'fallo', detalle: res === null ? 'No se pudo saber cómo terminó en 30 minutos' : 'La corrida no terminó en 30 minutos' };
    } else if (res.state === 'not_found') {
      fin = r.incierto
        ? { como: 'no_llego', detalle: 'GitHub no contestó y no tiene una corrida de este pedido' }
        : { como: 'fallo', detalle: 'GitHub no tiene una corrida de este pedido' };
    } else {
      fin = { como: res.ok ? 'bien' : res.conclusion === 'cancelled' ? 'cancelada' : 'fallo', detalle: res.detail };
    }
  }
  // Todo de una vez (M-3 de la revisión): si el proceso se cae en medio, no se pierde lo que había que volver a pedir.
  return db.transaction(async (tx) => {
    if (!(await revisado(tx, r))) return 0;
    if (fin.como === 'bien') {
      await writeState(tx, REVISADA, { ok: true, en: now.toISOString(), detalle: fin.detalle } satisfies Revisada);
      return 1;
    }
    // Con candado (R-1 de la re-revisión): un guardado que llega ahora espera a que esto termine y luego pone su marca,
    // en vez de que esto la pise con la del cambio anterior.
    const [fila] = await tx.select({ value: systemState.value }).from(systemState).where(eq(systemState.key, REINTENTOS)).for('update');
    const actual = (fila?.value ?? null) as Reintentos | null;
    if ((actual?.cambio ?? null) !== (r.cambio ?? null)) return 1;
    // Con una fecha que el paso «web» ya cumple: la pide en este mismo paso del reloj.
    const otraVez = () => writeState(tx, PENDIENTE, new Date(now.getTime() - REINTENTO_MS).toISOString());
    if (fin.como === 'cancelada') {
      await otraVez();
      return 1;
    }
    const agotado = r.intentos >= TOPE_REINTENTOS;
    if (fin.como === 'fallo' || agotado) await writeState(tx, REVISADA, { ok: false, en: now.toISOString(), detalle: fin.detalle } satisfies Revisada);
    if (agotado) {
      console.error(`[web] la página no se pudo reconstruir después de ${r.intentos + 1} pedidos; se deja: ${fin.detalle}`);
      return 1;
    }
    console.error(`[web] la reconstrucción de la página no salió; se vuelve a pedir: ${fin.detalle}`);
    if (actual) {
      await writeState(tx, REINTENTOS, { ...actual, intentos: r.intentos + 1 } satisfies Reintentos);
    } else {
      // Sin fila no hay qué apartar: si un guardado la crea en este momento, la suya se queda y este cambio no se repite.
      const puesta = await tx
        .insert(systemState)
        .values({ key: REINTENTOS, value: { cambio: randomUUID(), intentos: r.intentos + 1 } satisfies Reintentos })
        .onConflictDoNothing()
        .returning({ key: systemState.key });
      if (puesta.length === 0) return 1;
    }
    await otraVez();
    return 1;
  });
}

/**
 * Se borra lo que había que revisar solo si sigue siendo lo que se leyó: si otro pedido salió mientras se preguntaba,
 * se revisa ese (lleva todo lo guardado) y este no se vuelve a pedir.
 */
async function revisado(db: DbOrTx, r: PorRevisar) {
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
