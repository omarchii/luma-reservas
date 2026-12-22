import { and, eq, inArray, sql } from 'drizzle-orm';
import { teamMember, user, userPermission } from '@/db/schema';
import type { DbOrTx } from '@/db';
import { readState, writeState, type StateKey } from '@/lib/system-state';
import { PERMISSION_CATALOG, type PermissionKey } from './catalog';
import { esPuestoDeSiempre } from '@/lib/puestos/nombres';
import { getAllRoleTemplates } from './service';

/**
 * `siTiene`: ese permiso del lote solo le llega a la cuenta que hoy tenga alguno de esos, además de traerlo la plantilla de su
 * puesto. A Soporte no se le pide.
 */
export type Lote = { key: StateKey; keys: readonly PermissionKey[]; siTiene?: Partial<Record<PermissionKey, readonly PermissionKey[]>> };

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

/** Los permisos de Caja (spec del dinero §14 y spec 3b §10; plan del 3a). Gerencia los ocho; Recepción corregir formas, el corte y dar códigos de muestra. */
export const LOTE_CAJA: Lote = {
  key: 'permisos.reparto.caja',
  keys: ['caja.corregir', 'caja.anular', 'caja.reembolsar', 'caja.corte', 'caja.ingresos', 'codigos.editar', 'codigos.dar', 'pagos.asignar'],
};

/**
 * Los permisos que suma el 3c (dibujo J4, 2026-12-17). Van en su propio lote: el de Caja (3a) ya se repartió en producción.
 * Nadie gana lo que le quitaron (usuario, 2026-12-22): corregir otros días, solo a quien hoy corrige el mismo día; ver las de
 * hoy, no a quien le quitaron todo lo de Caja. «Todo lo de Caja» son los ocho del grupo «Caja» de antes del 3c, los de
 * `LOTE_CAJA`, con los códigos y los pagos sin identificar: con uno que conserve, le llega. Cobrar un paquete es del grupo
 * «Alumnas» y no cuenta. Corre después de `LOTE_CAJA`: en una base donde los dos son nuevos, mira lo que aquel acaba de dar.
 */
export const LOTE_CAJA_3C: Lote = {
  key: 'permisos.reparto.caja-3c',
  keys: ['caja.hoy', 'caja.corregir.otros', 'cobros.editar'],
  siTiene: { 'caja.hoy': LOTE_CAJA.keys, 'caja.corregir.otros': ['caja.corregir'] },
};

/**
 * Una sola vez por lote: a cada cuenta del equipo que ya existía le da los permisos del lote que trae la plantilla
 * guardada de su puesto (y, si el lote lo pide, solo a quien ya tenga otro: `siTiene`); a Soporte, los de
 * `permisosDeSoporte` (todos menos los de salud). No cambia ninguna plantilla ni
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
    // Lo que cada cuenta tiene hoy de lo que el lote pide (`siTiene`); si no pide nada, no se lee.
    const pedidos = [...new Set(Object.values(lote.siTiene ?? {}).flat())];
    const tienen = pedidos.length === 0 ? [] : await tx.select({ id: userPermission.userId, k: userPermission.permissionKey }).from(userPermission).where(inArray(userPermission.permissionKey, pedidos));
    const tiene = new Set(tienen.map((x) => `${x.id} ${x.k}`));
    const cumple = (id: string, k: PermissionKey) => lote.siTiene?.[k]?.some((p) => tiene.has(`${id} ${p}`)) ?? true;
    let dados = 0;
    for (const c of cuentas) {
      // Solo los tres de siempre, por su clave y a propósito (spec del panel, «Permisos de versiones futuras»): a un puesto
      // agregado y a sus cuentas no les llegan solos; Gerencia los prende. Una cuenta sin puesto no recibe nada.
      // En una constante: el tipo angosto de `c.role` no llega dentro de la función de `filter`.
      const role = esPuestoDeSiempre(c.role) ? c.role : null;
      const keys = c.support ? lote.keys.filter((k) => soporte.includes(k)) : role ? lote.keys.filter((k) => (plantillas[role] ?? []).includes(k) && cumple(c.id, k)) : [];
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

/** La clave de estado del reparto de «Escribir la nota en todas las clases». */
export const REPARTO_NOTA_TODAS: StateKey = 'permisos.reparto.nota-todas';

/**
 * Una sola vez (sección 12 de la spec del panel): «Escribir la nota en todas las clases» a las cuentas de Gerencia y de
 * Recepción que ya tienen guardada «Escribir la nota de las clases que da», y a Soporte. A quien se le quitó la nota no se
 * le da, ni a Coach ni a un puesto agregado ni a una cuenta sin puesto: así nadie gana ni pierde lo que tenía cuando la
 * nota de todas era «por no ser coach» (decisión 12). No cabe en un lote: un lote da lo de la plantilla sin mirar lo que la
 * cuenta tiene, y `syncCatalog` ya sumó el permiso a las plantillas de Gerencia y Recepción (se lo daría a quien se le
 * quitó la nota). Mismo candado y misma forma que los lotes: con dos release a la vez, el segundo encuentra el estado y
 * da 0. Correr después de `syncCatalog` (el permiso tiene que estar en `permission`) y de los lotes.
 */
export async function repartirNotaTodas(db: DbOrTx): Promise<number> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('luma:permisos.reparto'))`);
    if (await readState(tx, REPARTO_NOTA_TODAS)) return 0;
    const conNota = await tx
      .select({ id: user.id })
      .from(user)
      .innerJoin(userPermission, and(eq(userPermission.userId, user.id), eq(userPermission.permissionKey, 'clases.nota')))
      .where(inArray(user.role, ['duena', 'recepcion']));
    const soporte = await tx.select({ id: user.id }).from(user).where(eq(user.support, true));
    const ids = [...new Set([...conNota, ...soporte].map((c) => c.id))];
    const dados =
      ids.length === 0
        ? []
        : await tx
            .insert(userPermission)
            .values(ids.map((userId) => ({ userId, permissionKey: 'clases.nota_todas' })))
            .onConflictDoNothing()
            .returning({ userId: userPermission.userId });
    await writeState(tx, REPARTO_NOTA_TODAS, { at: new Date().toISOString(), dados: dados.length });
    return dados.length;
  });
}
