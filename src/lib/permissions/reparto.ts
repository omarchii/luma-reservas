import { user, userPermission } from '@/db/schema';
import type { DbOrTx } from '@/db';
import { readState, writeState, type StateKey } from '@/lib/system-state';
import { PERMISSION_CATALOG, toRoleKey, type PermissionKey } from './catalog';
import { getAllRoleTemplates } from './service';

export type Lote = { key: StateKey; keys: readonly PermissionKey[] };

/**
 * Lo de salud no va a Soporte (decisión del 2026-12-06): el permiso que firma la alumna dice que lo ven su coach y
 * Gerencia. Como nadie del estudio puede editar a Soporte, así se queda.
 */
export const SALUD: readonly PermissionKey[] = ['salud.ver_propias', 'salud.ver_todas'];

/** Los permisos de la cuenta de Soporte: todo el catálogo menos lo de salud. Lo usan el reparto y `pnpm crear-soporte`. */
export function permisosDeSoporte(): PermissionKey[] {
  return PERMISSION_CATALOG.map((p) => p.key).filter((k) => !SALUD.includes(k));
}

/** Los permisos del panel de reservas (plan del 2026-12-06). */
export const LOTE_RESERVAS: Lote = {
  key: 'permisos.reparto.reservas-panel',
  keys: [
    'clases.ver_todas', 'clases.ver_propias', 'lista.pasar', 'lista.corregir', 'salud.ver_propias', 'salud.ver_todas',
    'clases.nota', 'reservas.alumnas', 'pausas.contestar', 'clases.cancelar', 'clases.mover', 'clases.coach',
  ],
};

/**
 * Una sola vez por lote: a cada cuenta del equipo que ya existía le da los permisos del lote que trae la plantilla
 * guardada de su rol; a Soporte, los de `permisosDeSoporte` (todos menos los de salud). No cambia ninguna plantilla ni
 * toca permisos de antes. Las cuentas que se crean después reciben su plantilla al crearse. Correr después de
 * `syncCatalog` (que ya sumó los nuevos a las plantillas). Lo llaman `scripts/release.ts` (Railway, antes de cada
 * despliegue) y `scripts/seed.ts` (local).
 */
export async function repartirPermisosNuevos(db: DbOrTx, lote: Lote): Promise<number> {
  return db.transaction(async (tx) => {
    if (await readState(tx, lote.key)) return 0;
    const plantillas = await getAllRoleTemplates(tx);
    const soporte = permisosDeSoporte();
    const cuentas = await tx.select({ id: user.id, role: user.role, support: user.support }).from(user);
    let dados = 0;
    for (const c of cuentas) {
      const role = toRoleKey(c.role);
      const keys = c.support ? lote.keys.filter((k) => soporte.includes(k)) : role ? lote.keys.filter((k) => plantillas[role].includes(k)) : [];
      if (keys.length === 0) continue;
      const rows = await tx
        .insert(userPermission)
        .values(keys.map((k) => ({ userId: c.id, permissionKey: k })))
        .onConflictDoNothing()
        .returning({ key: userPermission.permissionKey });
      dados += rows.length;
    }
    await writeState(tx, lote.key, { at: new Date().toISOString(), dados });
    return dados;
  });
}
