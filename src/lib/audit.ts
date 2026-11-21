import { desc, eq, isNull, or, sql } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { auditLog, user } from '@/db/schema';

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
};

export async function logAudit(db: DbOrTx, entry: AuditEntry) {
  await db.insert(auditLog).values({
    actorId: entry.actorId,
    action: entry.action,
    entity: entry.entity,
    entityId: entry.entityId ?? null,
    summary: entry.summary,
    fields: entry.fields ?? null,
  });
}

/** Los últimos cambios, del más nuevo al más viejo, con el nombre de quien los hizo. */
export async function listRecentAudit(db: DbOrTx, limit: number) {
  return db
    .select({ id: auditLog.id, action: auditLog.action, summary: auditLog.summary, createdAt: auditLog.createdAt, actorName: user.name })
    .from(auditLog)
    .leftJoin(user, eq(user.id, auditLog.actorId))
    // Lo que hizo Soporte no se muestra al estudio (queda en la base). Sin autor (null) sí sale.
    .where(or(isNull(user.id), eq(user.support, false)))
    .orderBy(desc(auditLog.createdAt), desc(auditLog.id))
    .limit(limit);
}
