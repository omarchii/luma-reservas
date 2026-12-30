import { and, desc, eq, inArray, isNull, notInArray, or, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { DbOrTx } from '@/db';
import { auditLog, user } from '@/db/schema';
import { personPhotoKey } from '@/lib/accounts/photo';

/** El nombre de una persona como lo ve el estudio: el de Soporte no se muestra. */
export const shownName = sql<string | null>`case when ${user.support} then null else ${user.name} end`;

/** Si la cuenta es la de Soporte (oculta para el estudio). */
export async function isSupportUser(db: DbOrTx, id: string) {
  const [row] = await db.select({ support: user.support }).from(user).where(eq(user.id, id));
  return row?.support ?? false;
}

/** Cómo firma ante el estudio quien revisa o aprueba: Soporte firma como "Gerencia". */
export async function reviewerName(db: DbOrTx, actor: { id: string; name: string }) {
  return (await isSupportUser(db, actor.id)) ? 'Gerencia' : actor.name;
}

export type AuditEntry = {
  actorId: string | null;
  action: string;
  entity: string;
  entityId?: string;
  summary: string;
  /** Qué campos cambió (los mismos nombres que usa "Vas a publicar"), para decir quién cambió cada uno. */
  fields?: string[];
  /**
   * `created_at` con la hora de la base al escribirla (`clock_timestamp()`), no la del inicio de la transacción: para
   * entradas que se escriben con un candado puesto y se leen por orden (como `notifyStudent` en booking/core.ts).
   */
  horaReal?: boolean;
};

export async function logAudit(db: DbOrTx, entry: AuditEntry) {
  await db.insert(auditLog).values({
    actorId: entry.actorId,
    action: entry.action,
    entity: entry.entity,
    entityId: entry.entityId ?? null,
    summary: entry.summary,
    fields: entry.fields ?? null,
    ...(entry.horaReal ? { createdAt: sql`clock_timestamp()` } : {}),
  });
}

const target = alias(user, 'target');

/** Las acciones de «Ver como» en la bitácora (`ver-como/actions.ts`). «Lo último» del Inicio las quita en la consulta. */
export const VER_COMO = { empieza: 'cuenta.ver_como', termina: 'cuenta.ver_como_fin' } as const;

/**
 * Los últimos cambios, del más nuevo al más viejo, con su entidad y el nombre y la foto (llave) de quien los hizo. Las
 * opciones filtran antes del tope («Lo último» del Inicio): `entities`, solo esas entidades (por permiso);
 * `exceptActions`, sin esas acciones («Ver como»). Sin opciones, todos.
 */
export async function listRecentAudit(db: DbOrTx, limit: number, opts: { entities?: string[]; exceptActions?: string[] } = {}) {
  const { entities, exceptActions } = opts;
  if (entities?.length === 0) return [];
  return db
    .select({ id: auditLog.id, action: auditLog.action, entity: auditLog.entity, entityId: auditLog.entityId, summary: auditLog.summary, fields: auditLog.fields, createdAt: auditLog.createdAt, actorName: user.name, actorPhotoKey: personPhotoKey(auditLog.actorId) })
    .from(auditLog)
    .leftJoin(user, eq(user.id, auditLog.actorId))
    .leftJoin(target, and(eq(auditLog.entity, 'user'), eq(target.id, auditLog.entityId)))
    // Lo que hizo Soporte, o se hizo sobre su cuenta, no se muestra al estudio (queda en la base). Sin autor (null) sí sale.
    .where(
      and(
        or(isNull(user.id), eq(user.support, false)),
        or(isNull(target.id), eq(target.support, false)),
        entities ? inArray(auditLog.entity, entities) : undefined,
        exceptActions?.length ? notInArray(auditLog.action, exceptActions) : undefined,
      ),
    )
    .orderBy(desc(auditLog.createdAt), desc(auditLog.id))
    .limit(limit);
}
