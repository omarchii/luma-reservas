import { and, eq, inArray } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { puesto, user, userPermission } from '@/db/schema';
import { CambioMientrasError, marcaDe } from '@/lib/ajustes/marca';
import { logAudit } from '@/lib/audit';
import { UserFacingError } from '@/lib/errors';
import { closeApprovalNotifications } from '@/lib/notifications/service';
import { isPermissionKey, sortByCatalog, type PermissionKey } from './catalog';
import { NO_TE_LO_QUITES, QUEDA_AL_MENOS_UNA, assertActorStillCan, assertCan, countActiveHolders, getRoleTemplate, lockAccountAdmin, permisosGuardados, type Actor } from './service';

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

/** Respaldo: toda cuenta lleva puesto (2026-12-13, la base lo obliga); si aun así llegara una sin él, no se toca nada. */
export const SIN_PUESTO = 'Todavía no tiene puesto. Elige uno.';
const NO_ESTA = 'No encontramos a esa persona.';
/** «Su puesto» sobre la propia cuenta (duda 4): el mismo texto que `setUserPermission` (`service.ts`). */
export { NO_TE_LO_QUITES };
/**
 * Invitar o «Su puesto» con un puesto que otra persona quitó mientras tanto (spec, renglón 753). Vive aquí y no en
 * `src/lib/puestos/cambiar.ts`: aquel es server-only y el alta corre también en los scripts, fuera de Next.
 */
export const PUESTO_YA_NO_EXISTE_ELIGE = 'Ese puesto ya no existe. Elige otro.';

/** Lo que tiene una persona, en el orden del catálogo, con su marca (la que manda «Deshacer»). */
export type PermisosDe = { permisos: PermissionKey[]; marca: string };
/** `antes.permisos` es lo que manda «Deshacer»; `ahora.marca`, su marca. `puesto`: el nombre del puesto, leído de la tabla. */
export type Regreso = { nombre: string; puesto: string; antes: PermisosDe; ahora: PermisosDe; cambios: number };

/** Lo de ahora cuando le cambiaron el puesto mientras se veía: su clave, o null si no tiene. */
export type PuestoDeHoy = { puesto: string | null };

function vista(permisos: Iterable<PermissionKey>): PermisosDe {
  const ordenados = sortByCatalog(permisos);
  return { permisos: ordenados, marca: marcaDe(ordenados) };
}

/**
 * El rastro de la bitácora (en `fields`, que no sale en la frase): qué se quitó y qué se dio, con sus claves y en el
 * orden del catálogo, por ejemplo `['quitó:web.publicar', 'dio:alumnas.ver']`. La frase dice «Regresó a…» o «Deshizo…»;
 * esto dice qué cambió, también lo de salud que dé un «Deshacer» (acepta cualquier lista). Lo usan también crear, guardar
 * y quitar un puesto (`src/lib/puestos/cambiar.ts`).
 */
export function rastro(quitar: PermissionKey[], dar: PermissionKey[]): string[] {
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
    throw new UserFacingError(QUEDA_AL_MENOS_UNA);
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
 * guardado en este momento, `CambioMientrasError` con lo de ahora (`PermisosDe`) y no se toca nada. Sin puesto (respaldo:
 * ya no puede existir) no hay «Deshacer».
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

/**
 * El puesto que se va a dar, bloqueado hasta que termine la transacción con FOR KEY SHARE, el mismo candado que pide la
 * llave foránea: así nadie lo quita a la mitad (`quitarPuesto` lo pide FOR UPDATE y espera; si llegó antes, aquí ya no
 * se encuentra). Si no está: PUESTO_YA_NO_EXISTE_ELIGE. Lo usan «Su puesto» y el alta (`insertMember`).
 */
export async function puestoParaDar(tx: DbOrTx, clave: string): Promise<{ clave: string; nombre: string }> {
  const [p] = await tx.select({ clave: puesto.clave, nombre: puesto.nombre }).from(puesto).where(eq(puesto.clave, clave)).for('key share');
  if (!p) throw new UserFacingError(PUESTO_YA_NO_EXISTE_ELIGE);
  return p;
}

/**
 * «Su puesto» (spec, renglones 730 a 733): le cambia el puesto y la deja con la plantilla guardada de ese puesto, en una
 * transacción, con el candado de las cuentas. Cuida lo mismo que `regresarAPuesto` (la última que maneja las cuentas,
 * Soporte, «Aprobar cambios de perfil»), salvo una cosa: si dejaría a quien actúa sin «Manejar las cuentas del equipo»,
 * no guarda nada y lo dice (NO_TE_LO_QUITES, duda 4); `regresarAPuesto` se lo deja sin avisar. Cualquier puesto de la
 * tabla, nunca «Sin puesto». Sin «Deshacer». Sin cambios, sin bitácora. `visto`: el puesto que tenía en la pantalla (null,
 * sin puesto); si otra persona se lo cambió mientras tanto, `CambioMientrasError` con el de ahora (`PuestoDeHoy`) y no se
 * toca nada.
 */
export async function cambiarPuesto(db: DbOrTx, actor: Actor, input: { userId: string; puesto: string; visto: string | null }): Promise<Regreso> {
  assertCan(actor, 'cuentas.gestionar');
  if (typeof input.puesto !== 'string' || input.puesto.length === 0) throw new UserFacingError('Revisa los datos.');
  return db.transaction(async (tx) => {
    await lockAccountAdmin(tx);
    await assertActorStillCan(tx, actor, 'cuentas.gestionar');
    const p = await persona(tx, input.userId);
    if (p.role !== input.visto) throw new CambioMientrasError({ puesto: p.role } satisfies PuestoDeHoy);
    const nuevo = await puestoParaDar(tx, input.puesto);
    const plantilla = new Set(await getRoleTemplate(tx, nuevo.clave));
    // Quien actúa tiene el permiso (assertActorStillCan): si el puesto nuevo no lo trae, se lo quitaría (duda 4).
    if (p.id === actor.id && !plantilla.has('cuentas.gestionar')) throw new UserFacingError(NO_TE_LO_QUITES);
    const cambiaPuesto = p.role !== nuevo.clave;
    // Primero el puesto: así, desde aquí, la cuenta ya no es «sin puesto» para nadie que la lea en esta transacción.
    if (cambiaPuesto) await tx.update(user).set({ role: nuevo.clave, updatedAt: new Date() }).where(eq(user.id, p.id));
    // `p` sin cambiar: `dejarCon` mira su puesto de antes (una cuenta sin puesto no era de las que manejan las cuentas).
    const { rastro: fields, ...r } = await dejarCon(tx, actor, p, plantilla);
    if (cambiaPuesto || r.cambios > 0) {
      await logAudit(tx, { actorId: actor.id, action: 'cuenta.puesto', entity: 'user', entityId: p.id, summary: `Pasó a ${p.name} a ${nuevo.nombre}`, fields });
    }
    return { nombre: p.name, puesto: nuevo.nombre, ...r };
  });
}
