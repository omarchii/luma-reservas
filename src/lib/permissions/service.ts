import { eq } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { permission, roleTemplate } from '@/db/schema';
import {
  DEFAULT_ROLE_TEMPLATES,
  PERMISSION_CATALOG,
  ROLE_KEYS,
  isPermissionKey,
  sortByCatalog,
  type PermissionKey,
  type RoleKey,
} from './catalog';

/**
 * Pone la base al día con el catálogo del código. Se corre en cada despliegue (db:seed).
 * - Actualiza textos de permisos existentes.
 * - Un permiso nuevo se agrega a las plantillas cuyo valor por defecto lo incluye.
 * - Un rol sin plantilla recibe la plantilla por defecto completa.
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

    for (const role of ROLE_KEYS) {
      const current = await tx.select().from(roleTemplate).where(eq(roleTemplate.role, role)).limit(1);
      const defaults = DEFAULT_ROLE_TEMPLATES[role];
      const toAdd = current.length === 0 ? defaults : defaults.filter((k) => !existing.has(k));
      if (toAdd.length > 0) {
        await tx
          .insert(roleTemplate)
          .values(toAdd.map((k) => ({ role, permissionKey: k })))
          .onConflictDoNothing();
      }
    }
  });
}

export async function getRoleTemplate(db: DbOrTx, role: RoleKey): Promise<PermissionKey[]> {
  const rows = await db.select({ key: roleTemplate.permissionKey }).from(roleTemplate).where(eq(roleTemplate.role, role));
  return sortByCatalog(rows.map((r) => r.key).filter(isPermissionKey));
}

export async function getAllRoleTemplates(db: DbOrTx): Promise<Record<RoleKey, PermissionKey[]>> {
  const entries = await Promise.all(ROLE_KEYS.map(async (r) => [r, await getRoleTemplate(db, r)] as const));
  return Object.fromEntries(entries) as Record<RoleKey, PermissionKey[]>;
}
