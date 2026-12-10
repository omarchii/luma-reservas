import { and, eq, inArray } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { puesto, user, userPermission } from '@/db/schema';
import { CambioMientrasError, marcaDe } from '@/lib/ajustes/marca';
import { logAudit } from '@/lib/audit';
import { UserFacingError } from '@/lib/errors';
import { closeApprovalNotifications } from '@/lib/notifications/service';
import { isPermissionKey, sortByCatalog, type PermissionKey } from './catalog';
import { assertActorStillCan, assertCan, countActiveHolders, getRoleTemplate, lockAccountAdmin, permisosGuardados, type Actor } from './service';

/*
 * «Regresar a lo de su puesto» (sección 9 de la spec del panel; decisión 8 de la rama 2) y su «Deshacer», cada uno en
 * una sola transacción. Antes la pantalla mandaba un permiso por vez y un fallo a la mitad dejaba a la persona a medias.
 * Cuida lo mismo que `setUserPermission`: nadie se quita a sí misma «Manejar las cuentas del equipo» (se queda sin
 * avisar, como el interruptor con candado de la pantalla); siempre queda alguien activo, que no sea Soporte, que maneje
 * las cuentas; la cuenta de Soporte no existe para el estudio (así lo de salud nunca le llega por aquí); y quitar
 * «Aprobar cambios de perfil» cierra sus avisos de solicitudes.
 *
 * Con los puestos como datos (plan de Ajustes, A3): acepta cualquier puesto de la tabla y lee su nombre de ahí. Y cambia
 * lo GUARDADO (`permisosGuardados`), no lo que vale: con «sin puesto, sin permisos», `getUserPermissions` da vacío a una
 * cuenta sin puesto, y a esa cuenta se le daría su plantilla sin quitarle lo viejo («Su puesto», A6, usa `dejarCon`).
 */

export const SIN_PUESTO = 'Todavía no tiene puesto. Elige uno.';
const NO_ESTA = 'No encontramos a esa persona.';
const ULTIMA = 'Tiene que quedar al menos una persona que pueda manejar las cuentas.';

/** Lo que tiene una persona, en el orden del catálogo, con su marca (la que manda «Deshacer»). */
export type PermisosDe = { permisos: PermissionKey[]; marca: string };
/** `antes.permisos` es lo que manda «Deshacer»; `ahora.marca`, su marca. `puesto`: el nombre del puesto, leído de la tabla. */
export type Regreso = { nombre: string; puesto: string; antes: PermisosDe; ahora: PermisosDe; cambios: number };

function vista(permisos: Iterable<PermissionKey>): PermisosDe {
  const ordenados = sortByCatalog(permisos);
  return { permisos: ordenados, marca: marcaDe(ordenados) };
}

/**
 * El rastro de la bitácora (en `fields`, que no sale en la frase): qué se quitó y qué se dio, con sus claves y en el
 * orden del catálogo, por ejemplo `['quitó:web.publicar', 'dio:alumnas.ver']`. La frase dice «Regresó a…» o «Deshizo…»;
 * esto dice qué cambió, también lo de salud que dé un «Deshacer» (acepta cualquier lista).
 */
function rastro(quitar: PermissionKey[], dar: PermissionKey[]): string[] {
  return [...sortByCatalog(quitar).map((k) => `quitó:${k}`), ...sortByCatalog(dar).map((k) => `dio:${k}`)];
}

type Persona = { id: string; name: string; role: string | null; active: boolean };

async function persona(tx: DbOrTx, userId: string): Promise<Persona> {
  const [p] = await tx
    .select({ id: user.id, name: user.name, role: user.role, active: user.active, support: user.support })
    .from(user)
    .where(eq(user.id, userId));
  // La cuenta de Soporte no existe para el estudio.
  if (!p || p.support) throw new UserFacingError(NO_ESTA);
  return p;
}

/** El nombre del puesto en la tabla. La llave de `user.role` no deja una clave que no esté ahí. */
async function nombreDePuesto(tx: DbOrTx, clave: string): Promise<string> {
  const [p] = await tx.select({ nombre: puesto.nombre }).from(puesto).where(eq(puesto.clave, clave));
  return p?.nombre ?? clave;
}

/**
 * Deja a `p` con `quiere` (más «Manejar las cuentas» si es quien actúa y ya lo tiene). Dentro de la transacción. Compara
 * contra lo GUARDADO (arriba): lo que sobra se borra aunque no valiera.
 */
async function dejarCon(tx: DbOrTx, actor: Actor, p: Persona, quiere: Set<PermissionKey>) {
  const tiene = await permisosGuardados(tx, p.id);
  if (p.id === actor.id && tiene.has('cuentas.gestionar')) quiere.add('cuentas.gestionar');
  const quitar = [...tiene].filter((k) => !quiere.has(k));
  const dar = [...quiere].filter((k) => !tiene.has(k));
  // Una cuenta sin puesto no contaba como quien maneja las cuentas (countActiveHolders, «sin puesto, sin permisos»):
  // quitarle lo guardado no deja a nadie sin ellas, así que no frena darle un puesto.
  if (quitar.includes('cuentas.gestionar') && p.active && p.role !== null && (await countActiveHolders(tx, 'cuentas.gestionar', p.id)) === 0) {
    throw new UserFacingError(ULTIMA);
  }
  if (quitar.length > 0) {
    await tx.delete(userPermission).where(and(eq(userPermission.userId, p.id), inArray(userPermission.permissionKey, quitar)));
  }
  if (dar.length > 0) {
    await tx
      .insert(userPermission)
      .values(dar.map((permissionKey) => ({ userId: p.id, permissionKey })))
      .onConflictDoNothing();
  }
  if (quitar.includes('perfil.aprobar')) await closeApprovalNotifications(tx, p.id);
  return { antes: vista(tiene), ahora: vista(quiere), cambios: quitar.length + dar.length, rastro: rastro(quitar, dar) };
}

/** La deja con la plantilla guardada de su puesto, sea de los tres o agregado. Sin cambios, no deja bitácora. */
export async function regresarAPuesto(db: DbOrTx, actor: Actor, input: { userId: string }): Promise<Regreso> {
  assertCan(actor, 'cuentas.gestionar');
  return db.transaction(async (tx) => {
    await lockAccountAdmin(tx);
    await assertActorStillCan(tx, actor, 'cuentas.gestionar');
    const p = await persona(tx, input.userId);
    if (p.role === null) throw new UserFacingError(SIN_PUESTO);
    const nombre = await nombreDePuesto(tx, p.role);
    const { rastro: fields, ...r } = await dejarCon(tx, actor, p, new Set(await getRoleTemplate(tx, p.role)));
    if (r.cambios > 0) {
      await logAudit(tx, { actorId: actor.id, action: 'permiso.puesto', entity: 'user', entityId: p.id, summary: `Regresó a ${p.name} a lo de ${nombre}`, fields });
    }
    return { nombre: p.name, puesto: nombre, ...r };
  });
}

/**
 * «Deshacer»: la deja con `permisos` (lo que tenía). `marca` es la de lo que quedó al regresarla: si no coincide con lo
 * guardado en este momento, `CambioMientrasError` con lo de ahora (`PermisosDe`) y no se toca nada. Sin puesto no hay
 * «Deshacer» (no hubo regreso y lo guardado no vale).
 */
export async function restaurarPermisos(db: DbOrTx, actor: Actor, input: { userId: string; permisos: string[]; marca: string }): Promise<PermisosDe> {
  assertCan(actor, 'cuentas.gestionar');
  const permisos = input.permisos.map((k) => {
    if (!isPermissionKey(k)) throw new UserFacingError('Ese permiso no existe.');
    return k;
  });
  return db.transaction(async (tx) => {
    await lockAccountAdmin(tx);
    await assertActorStillCan(tx, actor, 'cuentas.gestionar');
    const p = await persona(tx, input.userId);
    if (p.role === null) throw new UserFacingError(SIN_PUESTO);
    const actual = vista(await permisosGuardados(tx, p.id));
    if (actual.marca !== input.marca) throw new CambioMientrasError(actual);
    const r = await dejarCon(tx, actor, p, new Set(permisos));
    if (r.cambios > 0) {
      await logAudit(tx, { actorId: actor.id, action: 'permiso.puesto_deshacer', entity: 'user', entityId: p.id, summary: `Deshizo el regreso de ${p.name} a lo de su puesto`, fields: r.rastro });
    }
    return r.ahora;
  });
}
