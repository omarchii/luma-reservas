import { and, eq, isNotNull, ne, sql } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { permission, puesto, roleTemplate, user, userPermission } from '@/db/schema';
import { logAudit } from '@/lib/audit';
import { UserFacingError } from '@/lib/errors';
import { closeApprovalNotifications } from '@/lib/notifications/service';
import { PUESTOS_DE_SIEMPRE } from '@/lib/puestos/nombres';
import { readState, writeState } from '@/lib/system-state';
import { DEFAULT_ROLE_TEMPLATES, PERMISSION_CATALOG, isPermissionKey, permissionLabel, sortByCatalog, type PermissionKey } from './catalog';

/**
 * Pone la base al día con el catálogo del código. Se corre en cada despliegue (db:seed).
 * - Actualiza textos de permisos existentes.
 * - Un permiso nuevo se agrega a las plantillas cuyo valor por defecto lo incluye.
 * - Un puesto recibe la plantilla por defecto completa solo la primera vez (se anota en system_state).
 *   Después solo recibe los permisos nuevos del catálogo: si la dueña vació su plantilla, se queda vacía.
 * - Solo los tres de siempre, por su clave y a propósito (spec del panel, «Permisos de versiones futuras»): un puesto
 *   agregado empieza con lo que Gerencia le prendió y los permisos de versiones futuras no le llegan solos.
 */
export async function syncCatalog(db: DbOrTx) {
  await db.transaction(async (tx) => {
    const existing = new Set((await tx.select({ key: permission.key }).from(permission)).map((r) => r.key));

    for (const p of PERMISSION_CATALOG) {
      await tx
        .insert(permission)
        .values({ key: p.key, label: p.label, description: p.description })
        .onConflictDoUpdate({ target: permission.key, set: { label: p.label, description: p.description } });
    }

    const saved = await readState<string[]>(tx, 'permisos.roles_iniciados');
    // Base sembrada antes de que existiera esta clave: sus plantillas ya se iniciaron, aunque la dueña las haya vaciado.
    const started = new Set(saved ?? (existing.size > 0 ? [...PUESTOS_DE_SIEMPRE] : []));
    for (const role of PUESTOS_DE_SIEMPRE) {
      const current = await tx.select().from(roleTemplate).where(eq(roleTemplate.role, role)).limit(1);
      // Un puesto se llena completo solo la primera vez. Después solo recibe los permisos nuevos del catálogo:
      // si la dueña vació su plantilla, se queda vacía.
      const first = !started.has(role) && current.length === 0;
      const toAdd = first ? DEFAULT_ROLE_TEMPLATES[role] : DEFAULT_ROLE_TEMPLATES[role].filter((k) => !existing.has(k));
      if (toAdd.length > 0) {
        await tx
          .insert(roleTemplate)
          .values(toAdd.map((k) => ({ role, permissionKey: k })))
          .onConflictDoNothing();
      }
      started.add(role);
    }
    await writeState(tx, 'permisos.roles_iniciados', [...started].sort());
  });
}

/** La plantilla guardada de un puesto de la tabla (los tres o uno agregado), en el orden del catálogo. */
export async function getRoleTemplate(db: DbOrTx, clave: string): Promise<PermissionKey[]> {
  const rows = await db.select({ key: roleTemplate.permissionKey }).from(roleTemplate).where(eq(roleTemplate.role, clave));
  return sortByCatalog(rows.map((r) => r.key).filter(isPermissionKey));
}

/** Las plantillas guardadas de todos los puestos de la tabla; uno sin nada prendido trae []. */
export async function getAllRoleTemplates(db: DbOrTx): Promise<Record<string, PermissionKey[]>> {
  const [puestos, filas] = await Promise.all([
    db.select({ clave: puesto.clave }).from(puesto),
    db.select({ role: roleTemplate.role, key: roleTemplate.permissionKey }).from(roleTemplate),
  ]);
  const por = new Map<string, PermissionKey[]>(puestos.map((p) => [p.clave, []]));
  for (const f of filas) if (isPermissionKey(f.key)) por.get(f.role)?.push(f.key);
  return Object.fromEntries([...por].map(([clave, keys]) => [clave, sortByCatalog(keys)]));
}

/** Quien hace una acción. La sesión lo arma (Task 9); las pruebas lo arman con makeMember. */
export type Actor = { id: string; name: string; permissions: ReadonlySet<PermissionKey> };

export function assertCan(actor: Actor, key: PermissionKey) {
  if (!actor.permissions.has(key)) {
    throw new UserFacingError('No tienes permiso para hacer esto. Pídele acceso a gerencia.');
  }
}

/**
 * Respaldo de «sin puesto, sin permisos» (decisión 13 de la spec del panel): una cuenta del equipo sin puesto no tiene
 * permisos, aunque tenga guardados. Ya no puede existir (2026-12-13, decisión del usuario: la base lo obliga con
 * `user_con_puesto`), y «Sin puesto» salió de las pantallas; esto se queda para negar en vez de tronar si llegara una. Soporte queda fuera (no es un puesto; su `role` es siempre `duena`). La usan
 * `getUserPermissions` y `listMembers`; las consultas que juntan muchas cuentas la repiten en SQL con `user.role is not
 * null` (`countActiveHolders`, `approverIds`), donde Soporte ya está fuera.
 */
export function cuentaSinPuesto(u: { role: string | null; support: boolean }): boolean {
  return u.role === null && !u.support;
}

/**
 * Las filas de `user_permission` de una cuenta, sin mirar su puesto: para CAMBIARLAS (puesto.ts). Para saber qué puede,
 * `getUserPermissions`.
 */
export async function permisosGuardados(db: DbOrTx, userId: string): Promise<Set<PermissionKey>> {
  const rows = await db.select({ key: userPermission.permissionKey }).from(userPermission).where(eq(userPermission.userId, userId));
  return new Set(rows.map((r) => r.key).filter(isPermissionKey));
}

/**
 * Lo que una cuenta puede hacer: lo guardado, salvo sin puesto (`cuentaSinPuesto`), que es nada. De aquí lo toman la
 * sesión (`loadMember`), «Ver el panel como…» (`resolveViewAs` → `loadMember`), `assertActorStillCan` e `isManager`
 * (email-change.ts). Una sola consulta.
 */
export async function getUserPermissions(db: DbOrTx, userId: string): Promise<Set<PermissionKey>> {
  const rows = await db
    .select({ role: user.role, support: user.support, key: userPermission.permissionKey })
    .from(user)
    .leftJoin(userPermission, eq(userPermission.userId, user.id))
    .where(eq(user.id, userId));
  if (rows.length === 0 || cuentaSinPuesto(rows[0])) return new Set();
  return new Set(
    rows
      .map((r) => r.key)
      .filter((k): k is string => k !== null)
      .filter(isPermissionKey),
  );
}

/** Cuántas personas ACTIVAS tienen el permiso, sin contar a `exceptUserId`. Ni Soporte ni una cuenta sin puesto cuentan. */
export async function countActiveHolders(db: DbOrTx, key: PermissionKey, exceptUserId?: string) {
  const rows = await db
    .select({ id: user.id })
    .from(userPermission)
    .innerJoin(user, eq(user.id, userPermission.userId))
    .where(
      and(
        eq(userPermission.permissionKey, key),
        eq(user.active, true),
        eq(user.support, false),
        // «Sin puesto, sin permisos» (`cuentaSinPuesto`).
        isNotNull(user.role),
        exceptUserId ? ne(user.id, exceptUserId) : undefined,
      ),
    );
  return rows.length;
}

/** Serializa los cambios que pueden dejar sin nadie que maneje cuentas. Llamar al inicio de la transacción. */
export async function lockAccountAdmin(tx: DbOrTx) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext('luma:cuentas.gestionar'))`);
}

/**
 * Revisa a quien actúa contra la base: puede haberse desactivado o perdido el permiso
 * desde que se armó su sesión. Llamar dentro de la transacción, después de lockAccountAdmin.
 */
export async function assertActorStillCan(tx: DbOrTx, actor: Actor, key: PermissionKey) {
  const [self] = await tx.select({ active: user.active }).from(user).where(eq(user.id, actor.id));
  if (!self?.active || !(await getUserPermissions(tx, actor.id)).has(key)) {
    throw new UserFacingError('No tienes permiso para hacer esto. Pídele acceso a gerencia.');
  }
}

/** Respaldo (decisión 13): a una cuenta sin puesto no se le prende ni se le apaga nada. La base ya no deja que exista. */
export const DALE_UN_PUESTO = 'Dale un puesto primero.';
/** Nadie se quita a sí misma «Manejar las cuentas del equipo». También «Su puesto» (`puesto.ts`, que lo vuelve a exportar). */
export const NO_TE_LO_QUITES = 'No puedes quitarte este permiso. Pídeselo a otra persona que maneje las cuentas.';
/** La última activa que maneja las cuentas: ni se lo quitan (aquí y en `puesto.ts`) ni la desactivan (`accounts/service.ts`). */
export const QUEDA_AL_MENOS_UNA = 'Tiene que quedar al menos una persona que pueda manejar las cuentas.';

export async function setUserPermission(db: DbOrTx, actor: Actor, targetUserId: string, key: string, enabled: boolean) {
  assertCan(actor, 'cuentas.gestionar');
  if (!isPermissionKey(key)) throw new UserFacingError('Ese permiso no existe.');

  await db.transaction(async (tx) => {
    await lockAccountAdmin(tx);

    await assertActorStillCan(tx, actor, 'cuentas.gestionar');

    const [target] = await tx
      .select({ id: user.id, name: user.name, active: user.active, support: user.support, role: user.role })
      .from(user)
      .where(eq(user.id, targetUserId));
    // La cuenta de Soporte no existe para el estudio.
    if (!target || target.support) throw new UserFacingError('No encontramos a esa persona.');
    if (cuentaSinPuesto(target)) throw new UserFacingError(DALE_UN_PUESTO);

    if (!enabled && key === 'cuentas.gestionar') {
      if (targetUserId === actor.id) {
        throw new UserFacingError(NO_TE_LO_QUITES);
      }
      if (target.active && (await countActiveHolders(tx, key, targetUserId)) === 0) {
        throw new UserFacingError(QUEDA_AL_MENOS_UNA);
      }
    }

    const changed = enabled
      ? await tx
          .insert(userPermission)
          .values({ userId: targetUserId, permissionKey: key })
          .onConflictDoNothing()
          .returning({ key: userPermission.permissionKey })
      : await tx
          .delete(userPermission)
          .where(and(eq(userPermission.userId, targetUserId), eq(userPermission.permissionKey, key)))
          .returning({ key: userPermission.permissionKey });
    if (changed.length === 0) return;
    if (!enabled && key === 'perfil.aprobar') await closeApprovalNotifications(tx, targetUserId);

    await logAudit(tx, {
      actorId: actor.id,
      action: enabled ? 'permiso.dar' : 'permiso.quitar',
      entity: 'user',
      entityId: targetUserId,
      summary: `${enabled ? 'Le dio' : 'Le quitó'} a ${target.name} el permiso "${permissionLabel(key)}"`,
    });
  });
}
