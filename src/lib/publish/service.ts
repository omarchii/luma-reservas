import { and, desc, eq, gt, inArray, isNull, ne } from 'drizzle-orm';
import type { Db, DbOrTx } from '@/db';
import { auditLog, publication, user } from '@/db/schema';
import { logAudit } from '@/lib/audit';
import { formatWhen } from '@/lib/dates';
import { UserFacingError, isUniqueViolation } from '@/lib/errors';
import { assertCan, type Actor } from '@/lib/permissions/service';
import type { PhotoStorage } from '@/lib/photos/storage';
import { diffSite, missingAltSlots, type ChangeSide, type SiteChange } from './diff';
import { ALREADY_PUBLISHING, MISSING_ALT, NOTHING_TO_PUBLISH, PUBLISH_FAILED } from './messages';
import type { Publisher, RunCheck } from './providers';
import { buildPublicSite, type SiteSnapshot } from './site';
import type { ChangeView, PhotoUrls, PublishView } from './view-types';

export const RUN_TIMEOUT_MS = 15 * 60_000;
export const CHECK_EVERY_MS = 5_000;

type PublicationRow = typeof publication.$inferSelect;

export async function lastDone(db: DbOrTx): Promise<PublicationRow | undefined> {
  const [row] = await db.select().from(publication).where(eq(publication.status, 'lista')).orderBy(desc(publication.numero)).limit(1);
  return row;
}

export async function running(db: DbOrTx): Promise<PublicationRow | undefined> {
  const [row] = await db.select().from(publication).where(eq(publication.status, 'publicando')).limit(1);
  return row;
}

async function latestFinished(db: DbOrTx): Promise<PublicationRow | undefined> {
  const [row] = await db.select().from(publication).where(ne(publication.status, 'publicando')).orderBy(desc(publication.numero)).limit(1);
  return row;
}

/** Sin ninguna publicación (no debería pasar después de sembrar), todo cuenta como cambio. */
const NOTHING_PUBLISHED = { formato: 1, estudio: {}, equipo: [], galeria: [] } as unknown as SiteSnapshot;

/** Lo publicado, lo guardado hoy y la diferencia entre los dos. */
export async function pendingChanges(db: DbOrTx) {
  const [done, current] = await Promise.all([lastDone(db), buildPublicSite(db)]);
  const published = (done?.snapshot as SiteSnapshot | undefined) ?? NOTHING_PUBLISHED;
  return { done, published, current, changes: diffSite(published, current) };
}

/** Cierra la publicación en curso. Si ya estaba cerrada, no hace nada (ni anota en la bitácora). */
export async function finishPublication(db: DbOrTx, numero: number, ok: boolean, detail: string | null) {
  const updated = await db
    .update(publication)
    .set({ status: ok ? 'lista' : 'fallo', finishedAt: new Date(), errorDetail: ok ? null : detail })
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

/** Congela lo guardado, lo anota como "publicando" y le pide a GitHub que reconstruya la web. */
export async function startPublication(db: Db, actor: Actor, publisher: Publisher, now = new Date()): Promise<{ numero: number }> {
  assertCan(actor, 'web.publicar');
  // Una publicación que pasó el plazo sin que nadie consultara se cierra como falla antes de intentar.
  await refreshPublication(db, publisher, now);
  let numero: number;
  try {
    // La copia se arma y se guarda en la misma transacción, con una sola vista de la base
    // (repeatable read): no puede mezclar un ajuste de antes con una ficha de después.
    numero = await db.transaction(
      async (tx) => {
        const { current, changes } = await pendingChanges(tx);
        if (changes.length === 0) throw new UserFacingError(NOTHING_TO_PUBLISH);
        if (missingAltSlots(current).length > 0) throw new UserFacingError(MISSING_ALT);
        const [row] = await tx.insert(publication).values({ status: 'publicando', snapshot: current, requestedBy: actor.id }).returning({ numero: publication.numero });
        await logAudit(tx, {
          actorId: actor.id,
          action: 'web.publicar',
          entity: 'publicacion',
          entityId: String(row.numero),
          summary: `Publicó la página (${changes.length === 1 ? '1 cambio' : `${changes.length} cambios`})`,
        });
        return row.numero;
      },
      { isolationLevel: 'repeatable read' },
    );
  } catch (err) {
    if (isUniqueViolation(err)) throw new UserFacingError(ALREADY_PUBLISHING);
    throw err;
  }

  try {
    await publisher.dispatch(numero);
  } catch (err) {
    console.error(`[publicar] no se pudo pedir la publicación ${numero}`, err);
    try {
      await finishPublication(db, numero, false, err instanceof Error ? err.message : String(err));
    } catch (finishErr) {
      console.error(`[publicar] no se pudo anotar la falla de la publicación ${numero}`, finishErr);
    }
    throw new UserFacingError(PUBLISH_FAILED);
  }
  return { numero };
}

/**
 * Pone al día la publicación en curso: le pregunta a GitHub cómo va, como mucho una vez cada
 * CHECK_EVERY_MS aunque haya varias pantallas abiertas. Pasados 15 minutos sin terminar, cuenta como falla.
 */
export async function refreshPublication(db: Db, publisher: Publisher, now = new Date()) {
  const run = await running(db);
  if (!run) return;
  if (run.checkedAt && now.getTime() - run.checkedAt.getTime() < CHECK_EVERY_MS) return;
  // Se aparta antes de preguntar: si otra pantalla ya la apartó, esta no pregunta.
  const claimed = await db
    .update(publication)
    .set({ checkedAt: now })
    .where(and(eq(publication.numero, run.numero), eq(publication.status, 'publicando'), run.checkedAt ? eq(publication.checkedAt, run.checkedAt) : isNull(publication.checkedAt)))
    .returning({ numero: publication.numero });
  if (claimed.length === 0) return;

  let result: RunCheck;
  try {
    result = await publisher.check({ numero: run.numero, startedAt: run.startedAt, runId: run.runId }, now);
  } catch (err) {
    // No se pudo preguntar: se vuelve a intentar en la siguiente consulta, hasta el límite de tiempo.
    console.error(`[publicar] no se pudo saber cómo va la publicación ${run.numero}`, err);
    result = { state: 'not_found' };
  }
  if (result.state !== 'not_found' && result.runId && result.runId !== run.runId) {
    await db.update(publication).set({ runId: result.runId }).where(eq(publication.numero, run.numero));
  }
  if (result.state === 'done') return finishPublication(db, run.numero, result.ok, result.detail);
  if (now.getTime() - run.startedAt.getTime() > RUN_TIMEOUT_MS) {
    return finishPublication(db, run.numero, false, `Sin terminar después de 15 minutos (${result.state})`);
  }
}

/** Quién hizo y cuándo el último cambio de cada renglón desde `since`, según la bitácora. */
async function authorsFor(db: DbOrTx, changes: SiteChange[], since: Date | null) {
  const out = new Map<string, { name: string | null; at: Date }>();
  if (changes.length === 0) return out;
  const rows = await db
    .select({ entity: auditLog.entity, entityId: auditLog.entityId, action: auditLog.action, createdAt: auditLog.createdAt, name: user.name })
    .from(auditLog)
    .leftJoin(user, eq(user.id, auditLog.actorId))
    .where(and(inArray(auditLog.entity, ['estudio', 'equipo', 'galeria']), since ? gt(auditLog.createdAt, since) : undefined))
    .orderBy(desc(auditLog.createdAt));
  for (const c of changes) {
    const t = c.target;
    const hit = rows.find((r) => {
      if (t.kind === 'setting') return r.entity === 'estudio' && r.entityId === t.key;
      if (t.kind === 'order') return r.action === 'equipo.ordenar';
      if (t.kind === 'gallery') return r.entity === 'galeria' && r.entityId === String(t.slot);
      return r.entity === 'equipo' && r.entityId === t.id;
    });
    if (hit) out.set(c.id, { name: hit.name, at: hit.createdAt });
  }
  return out;
}

function sideView(s: ChangeSide, storage: Pick<PhotoStorage, 'url'>): ChangeSide<PhotoUrls> {
  if (s.type !== 'photo') return s;
  return { ...s, photo: s.photo ? { small: storage.url(s.photo.smallKey), large: storage.url(s.photo.largeKey) } : null };
}

async function userName(db: DbOrTx, id: string | null) {
  if (!id) return null;
  const [row] = await db.select({ name: user.name }).from(user).where(eq(user.id, id));
  return row?.name ?? null;
}

/** Todo lo que el panel muestra sobre la página publicada, para la persona que ve la pantalla. */
export async function getPublishView(db: DbOrTx, viewer: Actor, storage: Pick<PhotoStorage, 'url'>, now = new Date()): Promise<PublishView> {
  const [{ done, current, changes }, run, latest] = await Promise.all([pendingChanges(db), running(db), latestFinished(db)]);
  const canPublish = viewer.permissions.has('web.publicar');
  const authors = canPublish ? await authorsFor(db, changes, done?.startedAt ?? null) : new Map();
  const changeViews: ChangeView[] = canPublish
    ? changes.map((c) => {
        const a = authors.get(c.id);
        return {
          id: c.id,
          target: c.target,
          summary: c.summary,
          doneMessage: c.doneMessage,
          revertLabel: c.revertLabel,
          before: sideView(c.before, storage),
          after: sideView(c.after, storage),
          canRevert: c.revertible && viewer.permissions.has(c.permission),
          fingerprint: c.fingerprint,
          who: a ? (a.name ?? 'El sistema') : null,
          when: a ? formatWhen(a.at, now) : null,
        };
      })
    : [];
  return {
    canPublish,
    count: changes.length,
    changes: changeViews,
    missingAlt: missingAltSlots(current),
    running: run ? { numero: run.numero } : null,
    lastDone: done ? { numero: done.numero, when: formatWhen(done.finishedAt ?? done.startedAt, now), by: await userName(db, done.requestedBy) } : null,
    lastFailed: latest && latest.status === 'fallo' && (!done || latest.numero > done.numero) ? { numero: latest.numero } : null,
  };
}
