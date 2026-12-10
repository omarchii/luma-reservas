import { and, eq, inArray, sql } from 'drizzle-orm';
import { teamMember, user, userPermission } from '@/db/schema';
import type { DbOrTx } from '@/db';
import { readState, writeState, type StateKey } from '@/lib/system-state';
import { PERMISSION_CATALOG, type PermissionKey } from './catalog';
import { esPuestoDeSiempre } from '@/lib/puestos/nombres';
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

/**
 * Vuelve Soporte a una cuenta que ya existe (lo usa `pnpm crear-soporte`), en una sola transacción: la marca, le suelta la
 * ficha del equipo si tenía (la ficha se queda), le da `permisosDeSoporte()` y le quita lo de salud, que pudo traer de la
 * plantilla de Gerencia al crearse. Devuelve los nombres de las fichas que se soltaron.
 */
export async function volverSoporte(db: DbOrTx, userId: string): Promise<string[]> {
  return db.transaction(async (tx) => {
    // Soporte no es un puesto, pero su `role` es siempre `duena` (spec del panel, «Sin puesto»): nunca queda sin puesto
    // ni con uno agregado, y la hoja de quitar un puesto nunca la nombra.
    await tx.update(user).set({ support: true, role: 'duena', updatedAt: new Date() }).where(eq(user.id, userId));
    // Soporte no es del equipo: si tenía una ficha ligada, se suelta (la ficha se queda).
    const fichas = await tx
      .update(teamMember)
      .set({ userId: null, updatedAt: new Date() })
      .where(eq(teamMember.userId, userId))
      .returning({ name: teamMember.name });
    await tx
      .insert(userPermission)
      .values(permisosDeSoporte().map((k) => ({ userId, permissionKey: k })))
      .onConflictDoNothing();
    await tx.delete(userPermission).where(and(eq(userPermission.userId, userId), inArray(userPermission.permissionKey, [...SALUD])));
    return fichas.map((f) => f.name);
  });
}

/** Los permisos del panel de reservas (plan del 2026-12-06). */
export const LOTE_RESERVAS: Lote = {
  key: 'permisos.reparto.reservas-panel',
  keys: [
    'clases.ver_todas', 'clases.ver_propias', 'lista.pasar', 'lista.corregir', 'salud.ver_propias', 'salud.ver_todas',
    'clases.nota', 'reservas.alumnas', 'pausas.contestar', 'clases.cancelar', 'clases.mover', 'clases.coach',
  ],
};

/** Los permisos de Alumnas del panel (plan del 2026-12-07). */
export const LOTE_ALUMNAS: Lote = {
  key: 'permisos.reparto.alumnas-panel',
  keys: [
    'alumnas.ver', 'alumnas.alta', 'alumnas.datos', 'alumnas.nota', 'paquetes.vender', 'paquetes.cortesia',
    'clases.devolver', 'clases.devolver_vencido', 'saldo.ajustar',
  ],
};

/** Los permisos de la semana y de Ajustes del panel (plan de la 2b, 2026-12-07). */
export const LOTE_AJUSTES: Lote = {
  key: 'permisos.reparto.ajustes-panel',
  keys: ['clases.abrir', 'ajustes.ver', 'horario.editar', 'paquetes.editar', 'politicas.editar', 'textos.editar'],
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
    // Dos release a la vez: el segundo espera al primero y ya encuentra el lote anotado.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('luma:permisos.reparto'))`);
    if (await readState(tx, lote.key)) return 0;
    const plantillas = await getAllRoleTemplates(tx);
    const soporte = permisosDeSoporte();
    const cuentas = await tx.select({ id: user.id, role: user.role, support: user.support }).from(user);
    let dados = 0;
    for (const c of cuentas) {
      // Solo los tres de siempre, por su clave y a propósito (spec del panel, «Permisos de versiones futuras»): a un puesto
      // agregado y a sus cuentas no les llegan solos; Gerencia los prende. Una cuenta sin puesto no recibe nada.
      // En una constante: el tipo angosto de `c.role` no llega dentro de la función de `filter`.
      const role = esPuestoDeSiempre(c.role) ? c.role : null;
      const keys = c.support ? lote.keys.filter((k) => soporte.includes(k)) : role ? lote.keys.filter((k) => (plantillas[role] ?? []).includes(k)) : [];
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
