import { and, count, desc, eq, isNotNull, isNull, like, ne } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { notification, user, userPermission } from '@/db/schema';
import { personPhotoKey } from '@/lib/accounts/photo';
import { shownName } from '@/lib/audit';
import { bajoRuta } from '@/lib/rutas';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { isUuid } from '@/lib/validation';

export type NotificationView = {
  id: string;
  message: string;
  href: string;
  /** De qué es, si quien lo creó lo dijo (`REF_CORREO_PAGO`). */
  refId?: string | null;
  readAt: Date | null;
  createdAt: Date;
  /** Quién lo originó (la foto chica que se ve de esa persona: personPhotoKey). null = el panel, o Soporte. */
  actor: { name: string; photoKey: string | null } | null;
};

/** El `refId` de «… no pudo pagar en línea: Conekta no acepta su correo»: esto y el id de la alumna (src/lib/compra/aviso-correo.ts). */
export const REF_CORREO_PAGO = 'correo-pago:';

/** Crea un aviso para cada persona. Usar dentro de la misma transacción que el cambio que lo origina. `createdAt`: sin ella, la de la base. */
export async function notifyUsers(db: DbOrTx, userIds: string[], n: { message: string; href: string; refId?: string; actorId?: string | null; createdAt?: Date }) {
  if (!bajoRuta(n.href, '/panel')) throw new Error(`Un aviso solo puede llevar a /panel, no a ${n.href}`);
  const ids = [...new Set(userIds)];
  if (ids.length === 0) return;
  await db.insert(notification).values(ids.map((userId) => ({ userId, message: n.message, href: n.href, refId: n.refId ?? null, actorId: n.actorId ?? null, createdAt: n.createdAt })));
}

/**
 * Personas activas que tienen ese permiso, menos `exceptUserId`. Soporte no es de ellas, ni una cuenta sin
 * puesto («sin puesto, sin permisos»: `cuentaSinPuesto`, en permissions/service.ts; aquí en SQL, como `countActiveHolders`).
 */
export async function personasCon(db: DbOrTx, permiso: PermissionKey, exceptUserId?: string): Promise<string[]> {
  const rows = await db
    .select({ id: user.id })
    .from(userPermission)
    .innerJoin(user, eq(user.id, userPermission.userId))
    .where(and(eq(userPermission.permissionKey, permiso), eq(user.active, true), eq(user.support, false), isNotNull(user.role), exceptUserId ? ne(user.id, exceptUserId) : undefined));
  return rows.map((r) => r.id);
}

/** Quienes pueden aprobar cambios de perfil, menos `exceptUserId`. */
export const approverIds = (db: DbOrTx, exceptUserId?: string): Promise<string[]> => personasCon(db, 'perfil.aprobar', exceptUserId);

/** Marca como leídos, para todas, los avisos de algo que ya se resolvió. */
export async function closeNotifications(db: DbOrTx, refId: string) {
  await db.update(notification).set({ readAt: new Date() }).where(and(eq(notification.refId, refId), isNull(notification.readAt)));
}

/** Cierra los avisos de solicitudes por revisar de una persona (cuando deja de poder aprobar). */
export async function closeApprovalNotifications(db: DbOrTx, userId: string) {
  await db
    .update(notification)
    .set({ readAt: new Date() })
    .where(and(eq(notification.userId, userId), isNull(notification.readAt), like(notification.href, '/panel/equipo/solicitudes/%')));
}

export async function listNotifications(db: DbOrTx, userId: string, limit = 30): Promise<NotificationView[]> {
  const rows = await db
    .select({
      id: notification.id,
      message: notification.message,
      href: notification.href,
      refId: notification.refId,
      readAt: notification.readAt,
      createdAt: notification.createdAt,
      actorName: shownName,
      photoKey: personPhotoKey(notification.actorId),
    })
    .from(notification)
    .leftJoin(user, eq(user.id, notification.actorId))
    .where(eq(notification.userId, userId))
    .orderBy(desc(notification.createdAt), desc(notification.id))
    .limit(limit);
  return rows.map(({ actorName, photoKey, ...r }) => ({ ...r, actor: actorName ? { name: actorName, photoKey } : null }));
}

export async function countUnread(db: DbOrTx, userId: string): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(notification)
    .where(and(eq(notification.userId, userId), isNull(notification.readAt)));
  return row?.n ?? 0;
}

/** Marca uno como leído y devuelve a dónde lleva. null si no existe o no es de esa persona. */
export async function markRead(db: DbOrTx, userId: string, id: string): Promise<string | null> {
  // Un id que no es uuid haría fallar la consulta en Postgres: se trata como "no existe".
  if (!isUuid(id)) return null;
  const [row] = await db
    .update(notification)
    .set({ readAt: new Date() })
    .where(and(eq(notification.id, id), eq(notification.userId, userId), isNull(notification.readAt)))
    .returning({ href: notification.href });
  if (row) return row.href;
  // Ya estaba leído: solo se devuelve a dónde lleva.
  return notificationHref(db, userId, id);
}

/** A dónde lleva un aviso, sin marcarlo como leído (para "Ver como"). null si no existe o no es de esa persona. */
export async function notificationHref(db: DbOrTx, userId: string, id: string): Promise<string | null> {
  if (!isUuid(id)) return null;
  const [row] = await db.select({ href: notification.href }).from(notification).where(and(eq(notification.id, id), eq(notification.userId, userId)));
  return row?.href ?? null;
}

export async function markAllRead(db: DbOrTx, userId: string) {
  await db.update(notification).set({ readAt: new Date() }).where(and(eq(notification.userId, userId), isNull(notification.readAt)));
}
