import { and, desc, eq, gt, inArray, isNull, ne, sql } from 'drizzle-orm';
import type { Db, DbOrTx } from '@/db';
import { auditLog, publication, user } from '@/db/schema';
import { isSupportUser, logAudit, shownName } from '@/lib/audit';
import { dbNow } from '@/lib/db-time';
import { formatWhen } from '@/lib/dates';
import { UserFacingError, isUniqueViolation } from '@/lib/errors';
import { assertCan, type Actor } from '@/lib/permissions/service';
import type { PhotoStorage } from '@/lib/photos/storage';
import { placeName } from '@/lib/gallery/slots';
import { SETTING_LABELS } from '@/lib/settings/schemas';
import { invalidSettingKeys } from '@/lib/settings/service';
import { auditKeyOf, diffSite, missingAltSlots, type ChangeSide, type SiteChange } from './diff';
import { ALREADY_PUBLISHING, NOTHING_TO_PUBLISH, PUBLISH_FAILED, invalidSettingsMessage } from './messages';
import { DispatchUncertainError, type Publisher, type RunCheck } from './providers';
import { buildPublicSite, type SiteSnapshot } from './site';
import type { ChangeView, PhotoUrls, PublishView } from './view-types';

/** Plazo desde que la corrida empieza a trabajar (sale de la fila de GitHub). */
export const RUN_TIMEOUT_MS = 15 * 60_000;
/** Tope total desde el aviso, aunque la corrida se quede en la fila (por ejemplo detrás de un push largo). */
export const TOTAL_TIMEOUT_MS = 30 * 60_000;
export const CHECK_EVERY_MS = 5_000;

type PublicationRow = typeof publication.$inferSelect;

/** Marca al principio del detalle de una falla al pedir la publicación (no del build): así la pantalla sabe qué decir. */
export const DISPATCH_FAIL_MARK = '[aviso] ';

export async function lastDone(db: DbOrTx): Promise<PublicationRow | undefined> {
  const [row] = await db.select().from(publication).where(eq(publication.status, 'lista')).orderBy(desc(publication.numero)).limit(1);
  return row;
}

export async function running(db: DbOrTx): Promise<PublicationRow | undefined> {
  const [row] = await db.select().from(publication).where(eq(publication.status, 'publicando')).limit(1);
  return row;
}

/**
 * Si la ficha sale en la última publicación lista o en la que está corriendo (al terminar, la web la enseña: N-1 de la
 * re-revisión de coach-web). Solo entonces esconderla, quitarla o volver a enseñarla cambia la web al momento
 * (`enLaPagina`); si no, espera a «Publicar» (decidido por el usuario el 2026-12-08).
 */
export async function estaPublicada(db: DbOrTx, teamMemberId: string): Promise<boolean> {
  // Una tras otra, como en pendingChanges: puede venir de una transacción. Primero la que corre, como pedirReconstruccion:
  // si termina entre las dos lecturas, la segunda ya la ve como lista; al revés, no saldría en ninguna de las dos.
  for (const p of [await running(db), await lastDone(db)]) {
    if ((p?.snapshot as SiteSnapshot | undefined)?.equipo.some((m) => m.id === teamMemberId)) return true;
  }
  return false;
}

async function latestFinished(db: DbOrTx): Promise<PublicationRow | undefined> {
  const [row] = await db.select().from(publication).where(ne(publication.status, 'publicando')).orderBy(desc(publication.numero)).limit(1);
  return row;
}

/** Sin ninguna publicación (no debería pasar después de sembrar), todo cuenta como cambio. */
const NOTHING_PUBLISHED = { formato: 1, estudio: {}, equipo: [], galeria: [] } as unknown as SiteSnapshot;

/** Lo publicado, lo guardado hoy y la diferencia entre los dos. */
export async function pendingChanges(db: DbOrTx) {
  // Una tras otra: dentro de una transacción (Regresar, la vista) las consultas van en fila de todos modos.
  const done = await lastDone(db);
  const current = await buildPublicSite(db);
  const published = (done?.snapshot as SiteSnapshot | undefined) ?? NOTHING_PUBLISHED;
  return { done, published, current, changes: diffSite(published, current) };
}

/** Cambia cada vez que se guarda algo que sale en la página o termina una publicación. */
async function changeStamp(db: DbOrTx): Promise<string> {
  const r = await db.execute(sql`select
    (select max(updated_at) from setting)::text as s,
    (select max(updated_at) from team_member)::text as t,
    (select count(*) from team_member)::text as tc,
    (select max(updated_at) from gallery_slot)::text as g,
    (select count(*) from gallery_slot)::text as gc,
    (select count(*) from photo)::text as fc,
    (select max(created_at) from photo)::text as fm,
    (select max(numero) from publication where status = 'lista')::text as p`);
  return JSON.stringify(r.rows[0]);
}

/** Un resultado por base (en pruebas hay muchas bases a la vez; en el servidor, una). */
const cache = new WeakMap<object, { stamp: string; value: Awaited<ReturnType<typeof pendingChanges>> }>();

/**
 * Como pendingChanges, pero reutiliza el resultado mientras no cambie el sello. Solo para el panel (lectura).
 * El valor guardado es compartido: quien lo recibe no debe mutarlo.
 * `key` es la base de la que sale `db` (la raíz, no la transacción), para que el resultado sirva entre consultas.
 */
export async function pendingChangesCached(db: DbOrTx, key: object = db) {
  const stamp = await changeStamp(db);
  const hit = cache.get(key);
  if (hit && hit.stamp === stamp) return hit.value;
  const value = await pendingChanges(db);
  cache.set(key, { stamp, value });
  return value;
}

/** Cierra la publicación en curso. Si ya estaba cerrada, no hace nada (ni anota en la bitácora). */
export async function finishPublication(db: DbOrTx, numero: number, ok: boolean, detail: string | null) {
  const updated = await db
    .update(publication)
    .set({ status: ok ? 'lista' : 'fallo', finishedAt: sql`now()`, errorDetail: ok ? null : detail })
    .where(and(eq(publication.numero, numero), eq(publication.status, 'publicando')))
    .returning({ numero: publication.numero });
  if (updated.length === 0) return;
  await logAudit(db, {
    actorId: null,
    action: ok ? 'web.publicada' : 'web.publicar_fallo',
    entity: 'publicacion',
    entityId: String(numero),
    summary: ok ? 'La página quedó publicada' : 'No se pudo publicar la página',
  });
}

/**
 * Congela lo guardado, lo anota como "publicando" y le pide a GitHub que reconstruya la web.
 * @param now La hora de Postgres si se omite. Si se inyecta (pruebas), inyectarlo siempre en todas
 *   las llamadas de esa publicación: mezclar una hora inyectada con la de Postgres descuadra los plazos.
 */
export async function startPublication(db: Db, actor: Actor, publisher: Publisher, now?: Date): Promise<{ numero: number }> {
  assertCan(actor, 'web.publicar');
  const at = now ?? (await dbNow(db));
  // Una publicación que pasó el plazo sin que nadie consultara se cierra como falla antes de intentar.
  await refreshPublication(db, publisher, at);
  let numero: number;
  try {
    // La copia se arma y se guarda en la misma transacción, con una sola vista de la base
    // (repeatable read): no puede mezclar un ajuste de antes con una ficha de después.
    numero = await db.transaction(
      async (tx) => {
        const { done, current, changes } = await pendingChanges(tx);
        // Con la lista completa: Soporte publica lo suyo, y a quien no lo ve no se le ofrece Publicar con 0.
        if (changes.length === 0) throw new UserFacingError(NOTHING_TO_PUBLISH);
        const bad = await invalidSettingKeys(tx);
        if (bad.length > 0) {
          console.error('[publicar] ajustes guardados que no pasan su esquema', bad);
          throw new UserFacingError(invalidSettingsMessage(bad.map((k) => SETTING_LABELS[k])));
        }
        // Una foto de la galería sin descripción no detiene la publicación: sale como decorativa (alt="").
        const [row] = await tx.insert(publication).values({ status: 'publicando', snapshot: current, requestedBy: actor.id }).returning({ numero: publication.numero });
        // La bitácora cuenta lo que esta persona revisó, sin lo de Soporte (salvo que publique Soporte).
        const n = (await reviewableChanges(tx, actor.id, changes, done?.startedAt ?? null)).shown.length;
        await logAudit(tx, {
          actorId: actor.id,
          action: 'web.publicar',
          entity: 'publicacion',
          entityId: String(row.numero),
          summary: n === 0 ? 'Publicó la página' : `Publicó la página (${n === 1 ? '1 cambio' : `${n} cambios`})`,
        });
        return row.numero;
      },
      { isolationLevel: 'repeatable read' },
    );
  } catch (err) {
    if (isUniqueViolation(err)) throw new UserFacingError(ALREADY_PUBLISHING);
    throw err;
  }

  let runId: string | null;
  try {
    ({ runId } = await publisher.dispatch(numero));
  } catch (err) {
    if (err instanceof DispatchUncertainError) {
      // GitHub pudo haberlo aceptado: la publicación sigue "publicando" y la búsqueda por nombre decide.
      console.warn(`[publicar] ${err.message}; se buscará la corrida por nombre`);
      return { numero };
    }
    console.error(`[publicar] no se pudo pedir la publicación ${numero}`, err);
    try {
      await finishPublication(db, numero, false, `${DISPATCH_FAIL_MARK}${err instanceof Error ? err.message : String(err)}`);
    } catch (finishErr) {
      console.error(`[publicar] no se pudo anotar la falla de la publicación ${numero}`, finishErr);
    }
    throw new UserFacingError(PUBLISH_FAILED);
  }
  if (runId) {
    // GitHub ya aceptó el aviso: si esto falla, la búsqueda por nombre encuentra la corrida igual.
    try {
      await db.update(publication).set({ runId }).where(eq(publication.numero, numero));
    } catch (err) {
      console.error(`[publicar] no se pudo guardar el número de corrida de la publicación ${numero}`, err);
    }
  }
  return { numero };
}

/**
 * Pone al día la publicación en curso: le pregunta a GitHub cómo va, como mucho una vez cada
 * CHECK_EVERY_MS aunque haya varias pantallas abiertas. Cuenta como falla si la corrida lleva más de
 * 15 minutos trabajando, o si pasan 30 minutos desde el aviso sin terminar (aunque siga en la fila).
 * @param now La hora de Postgres si se omite. Si se inyecta (pruebas), inyectarlo siempre en todas
 *   las llamadas de esa publicación: mezclar una hora inyectada con la de Postgres descuadra los plazos.
 */
export async function refreshPublication(db: Db, publisher: Publisher, now?: Date) {
  const run = await running(db);
  if (!run) return;
  const at = now ?? (await dbNow(db));
  if (run.checkedAt && at.getTime() - run.checkedAt.getTime() < CHECK_EVERY_MS) return;
  // Se aparta antes de preguntar: si otra pantalla ya la apartó, esta no pregunta.
  const claimed = await db
    .update(publication)
    .set({ checkedAt: at })
    .where(and(eq(publication.numero, run.numero), eq(publication.status, 'publicando'), run.checkedAt ? eq(publication.checkedAt, run.checkedAt) : isNull(publication.checkedAt)))
    .returning({ numero: publication.numero });
  if (claimed.length === 0) return;

  let result: RunCheck;
  try {
    result = await publisher.check({ numero: run.numero, startedAt: run.startedAt, runId: run.runId }, at);
  } catch (err) {
    // No se pudo preguntar: se vuelve a intentar en la siguiente consulta, hasta el límite de tiempo.
    console.error(`[publicar] no se pudo saber cómo va la publicación ${run.numero}`, err);
    result = { state: 'not_found' };
  }
  if (result.state !== 'not_found' && result.runId && result.runId !== run.runId) {
    await db.update(publication).set({ runId: result.runId }).where(eq(publication.numero, run.numero));
  }
  // Se anota solo la primera vez: si alguien re-ejecuta la corrida en GitHub, el plazo sigue
  // contando desde el primer intento, no desde la re-ejecución.
  if (result.state === 'running' && result.startedRunningAt && !run.runStartedAt) {
    await db.update(publication).set({ runStartedAt: result.startedRunningAt }).where(eq(publication.numero, run.numero));
  }
  if (result.state === 'done') return finishPublication(db, run.numero, result.ok, result.detail);
  const runningSince = run.runStartedAt ?? (result.state === 'running' ? result.startedRunningAt : undefined);
  if (runningSince && at.getTime() - runningSince.getTime() > RUN_TIMEOUT_MS) {
    return finishPublication(db, run.numero, false, `La corrida no terminó en 15 minutos (${result.state})`);
  }
  if (at.getTime() - run.startedAt.getTime() > TOTAL_TIMEOUT_MS) {
    return finishPublication(db, run.numero, false, `Sin terminar 30 minutos después del aviso (${result.state})`);
  }
}

/** Margen antes de la publicación anterior: la fecha de una entrada es la del inicio de su transacción. */
const AUTHOR_MARGIN_MS = 10 * 60_000;

/**
 * Quién hizo y cuándo el último cambio de cada renglón, según la bitácora: la entrada más nueva de esa cosa
 * que tocó ese campo. Las entradas viejas sin `fields` valen para cualquier campo de la cosa.
 */
async function authorsFor(db: DbOrTx, changes: SiteChange[], since: Date | null) {
  const out = new Map<string, { name: string | null; at: Date; support: boolean }>();
  if (changes.length === 0) return out;
  const from = since ? new Date(since.getTime() - AUTHOR_MARGIN_MS) : null;
  const rows = await db
    .select({ entity: auditLog.entity, entityId: auditLog.entityId, fields: auditLog.fields, createdAt: auditLog.createdAt, name: shownName, support: user.support })
    .from(auditLog)
    .leftJoin(user, eq(user.id, auditLog.actorId))
    .where(and(inArray(auditLog.entity, ['estudio', 'equipo', 'galeria']), from ? gt(auditLog.createdAt, from) : undefined))
    .orderBy(desc(auditLog.createdAt), desc(auditLog.id));
  for (const c of changes) {
    const k = auditKeyOf(c.target);
    // El orden no lleva id: sus entradas son las de `equipo` sin id (ordenar, y regresar o deshacer el orden).
    const hit = rows.find((r) => r.entity === k.entity && r.entityId === (k.entityId ?? null) && (!r.fields || r.fields.includes(k.field)));
    if (hit) out.set(c.id, { name: hit.name, at: hit.createdAt, support: hit.support ?? false });
  }
  return out;
}

/**
 * Lo que hizo Soporte ya está aprobado: el estudio no lo revisa (ni lo cuenta). Sale a la página con la
 * siguiente publicación, porque la publicación lleva todo. La cuenta de Soporte sí lo ve todo.
 */
async function reviewableChanges(db: DbOrTx, viewerId: string, changes: SiteChange[], since: Date | null) {
  const authors = await authorsFor(db, changes, since);
  // Sin cambios de Soporte (o sin cambios) no hace falta saber quién ve.
  if (!changes.some((c) => authors.get(c.id)?.support)) return { authors, shown: changes };
  const shown = (await isSupportUser(db, viewerId)) ? changes : changes.filter((c) => !authors.get(c.id)?.support);
  return { authors, shown };
}

function sideView(s: ChangeSide, storage: Pick<PhotoStorage, 'url'>): ChangeSide<PhotoUrls> {
  if (s.type !== 'photo') return s;
  return { ...s, photo: s.photo ? { small: storage.url(s.photo.smallKey), large: storage.url(s.photo.largeKey), ...(s.photo.focus && { focus: s.photo.focus }) } : null };
}

async function userName(db: DbOrTx, id: string | null) {
  if (!id) return null;
  const [row] = await db.select({ name: shownName }).from(user).where(eq(user.id, id));
  return row?.name ?? null;
}

/**
 * Todo lo que el panel muestra sobre la página publicada, para la persona que ve la pantalla. Se arma en una
 * sola lectura (repeatable read): el número, los renglones y quién hizo cada uno salen de la misma vista de la base.
 */
export function getPublishView(
  db: Db,
  viewer: Actor,
  storage: Pick<PhotoStorage, 'url'>,
  opts: { readOnly?: boolean; now?: Date } = {},
): Promise<PublishView> {
  const now = opts.now ?? new Date();
  const readOnly = opts.readOnly ?? false;
  return db.transaction((tx) => buildPublishView(tx, viewer, storage, now, db, readOnly), { isolationLevel: 'repeatable read' });
}

/** Cuántos cambios hay en cada pantalla del panel: el aviso de Estudio, Equipo y Galería dice solo los suyos. */
function countByArea(changes: SiteChange[]): PublishView['countByArea'] {
  const out = { estudio: 0, equipo: 0, galeria: 0 };
  for (const c of changes) {
    const t = c.target;
    switch (t.kind) {
      case 'setting':
        out.estudio++;
        break;
      case 'gallery':
        out.galeria++;
        break;
      case 'member':
      case 'visible':
      case 'order':
        out.equipo++;
        break;
      default: {
        const never: never = t;
        throw new Error(`Cambio sin pantalla: ${JSON.stringify(never)}`);
      }
    }
  }
  return out;
}

/** De quién o de qué es el cambio, para describir sus fotos: "Foto nueva de Gaby". */
function subjectOf(t: SiteChange['target'], published: SiteSnapshot, current: SiteSnapshot): string {
  switch (t.kind) {
    case 'member':
    case 'visible':
      return current.equipo.find((m) => m.id === t.id)?.name ?? published.equipo.find((m) => m.id === t.id)?.name ?? 'el equipo';
    case 'order':
      return 'el equipo';
    case 'gallery':
      return placeName(t.slot);
    case 'setting':
      return SETTING_LABELS[t.key];
    default: {
      const never: never = t;
      throw new Error(`Cambio sin nombre: ${JSON.stringify(never)}`);
    }
  }
}

async function buildPublishView(db: DbOrTx, viewer: Actor, storage: Pick<PhotoStorage, 'url'>, now: Date, root: object, readOnly: boolean): Promise<PublishView> {
  // Una tras otra, como en pendingChanges: dentro de una transacción no se pueden mandar a la vez.
  const { done, published, current, changes } = await pendingChangesCached(db, root);
  const run = await running(db);
  const latest = await latestFinished(db);
  const canPublish = viewer.permissions.has('web.publicar');
  // Siempre, no solo para quien publica: el número también se filtra. Va fuera del caché, que es por contenido y no por persona.
  const { authors, shown } = await reviewableChanges(db, viewer.id, changes, done?.startedAt ?? null);
  const changeViews: ChangeView[] = canPublish
    ? shown.map((c) => {
        const a = authors.get(c.id);
        return {
          id: c.id,
          target: c.target,
          summary: c.summary,
          subject: subjectOf(c.target, published, current),
          doneMessage: c.doneMessage,
          revertLabel: c.revertLabel,
          before: sideView(c.before, storage),
          after: sideView(c.after, storage),
          canRevert: c.revertible && viewer.permissions.has(c.permission),
          fingerprint: c.fingerprint,
          who: a ? (a.name ?? 'LÜMA') : null,
          when: a ? formatWhen(a.at, now) : null,
        };
      })
    : [];
  // Fuera del caché, como todo lo que depende de quién ve: solo a quien publica le sirve saberlo.
  const invalidSettings = canPublish ? (await invalidSettingKeys(db)).map((k) => SETTING_LABELS[k]) : [];
  const failed = latest && latest.status === 'fallo' && (!done || latest.numero > done.numero) ? latest : null;
  return {
    canPublish,
    readOnly,
    count: shown.length,
    countByArea: countByArea(shown),
    changes: changeViews,
    missingAlt: missingAltSlots(current),
    invalidSettings,
    running: run ? { numero: run.numero, startedAt: run.startedAt.toISOString() } : null,
    lastDone: done ? { numero: done.numero, when: formatWhen(done.finishedAt ?? done.startedAt, now), by: await userName(db, done.requestedBy) } : null,
    lastFailed: failed ? { numero: failed.numero } : null,
    lastFailedReason: failed ? (failed.errorDetail?.startsWith(DISPATCH_FAIL_MARK) ? 'aviso' : 'construccion') : null,
  };
}
