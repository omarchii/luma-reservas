import { randomUUID } from 'node:crypto';
import { and, asc, eq, isNull, or } from 'drizzle-orm';
import { z } from 'zod';
import type { Db, DbOrTx } from '@/db';
import { puesto, session, teamMember, user, userPermission } from '@/db/schema';
import { deleteEmailChangeTokens } from '@/lib/accounts/email-change';
import { personPhotoKey } from '@/lib/accounts/photo';
import { logAudit } from '@/lib/audit';
import { UserFacingError, isUniqueViolation } from '@/lib/errors';
import { deleteResetTokens } from '@/lib/reset-tokens';
import { withdrawOpenRequestForMember } from '@/lib/team/withdraw';
import { isUuid, parseInput } from '@/lib/validation';
import { PERMISSION_CATALOG, isPermissionKey, sortByCatalog, type PermissionKey } from '@/lib/permissions/catalog';
import {
  assertActorStillCan,
  assertCan,
  countActiveHolders,
  cuentaSinPuesto,
  getUserPermissions,
  lockAccountAdmin,
  type Actor,
} from '@/lib/permissions/service';
import { PUESTOS_DE_SIEMPRE } from '@/lib/puestos/nombres';

export type InviteDeps = { sendInvite: (email: string) => Promise<void> };

const DUPLICATE_EMAIL = 'Ya hay una persona con ese correo.';
const TEAM_TAKEN = 'Esa ficha ya está ligada a otra persona.';
const TEAM_NOT_FOUND = 'No encontramos esa ficha del equipo. Recarga la página y elígela de nuevo.';
const TEAM_CHANGED = 'Alguien más cambió la ficha de esta persona hace un momento. Recarga la página e intenta de nuevo.';
// Cualquier uuid que Postgres acepte (isUuid); un id raro nunca llega a la base.
const teamMemberIdSchema = z.string({ error: 'Elige su ficha de la lista.' }).refine(isUuid, 'Elige su ficha de la lista.').nullable();

const nameSchema = z.string({ error: 'Revisa los datos.' }).trim().min(1, 'Escribe su nombre.').max(60, 'El nombre puede tener hasta 60 letras.');
// Lo mínimo de A3: los tres de siempre. A6 lo valida contra la tabla («Ese puesto ya no existe. Elige otro.»).
const roleSchema = z.enum(PUESTOS_DE_SIEMPRE, { error: 'Elige un puesto.' });

const memberInput = z.object({
  name: nameSchema,
  email: z.string({ error: 'Revisa los datos.' }).trim().toLowerCase().max(254, 'Revisa el correo, parece que le falta algo.').pipe(z.email('Revisa el correo, parece que le falta algo.')),
  role: roleSchema,
  permissions: z.array(z.string(), { error: 'Revisa los datos.' }).max(PERMISSION_CATALOG.length, 'Revisa los datos.').transform((arr) => [...new Set(arr.filter(isPermissionKey))]),
  teamMemberId: teamMemberIdSchema.optional(),
});
/** `role` como texto: las pantallas mandan la clave de un puesto de la tabla y `roleSchema` la revisa. */
export type MemberInput = Omit<z.input<typeof memberInput>, 'role'> & { role: string };

async function findUser(db: DbOrTx, id: string, lock = false) {
  const q = db.select().from(user).where(eq(user.id, id));
  const [u] = lock ? await q.for('no key update') : await q;
  // La cuenta de Soporte no existe para el estudio: se responde igual que si no estuviera.
  if (!u || u.support) throw new UserFacingError('No encontramos a esa persona.');
  return u;
}

/** Liga la ficha a la cuenta si nadie más la tiene (la bloquea hasta que termine la transacción). Devuelve su nombre. */
async function claimTeamMember(tx: DbOrTx, actorId: string | null, userId: string, teamMemberId: string) {
  if (!isUuid(teamMemberId)) throw new UserFacingError(TEAM_NOT_FOUND, 'teamMemberId');
  const [t] = await tx
    .select({ id: teamMember.id, name: teamMember.name, userId: teamMember.userId, removedAt: teamMember.removedAt })
    .from(teamMember)
    .where(eq(teamMember.id, teamMemberId))
    .for('update');
  // Una ficha quitada del equipo no se puede ligar.
  if (!t || t.removedAt) throw new UserFacingError(TEAM_NOT_FOUND, 'teamMemberId');
  if (t.userId === userId) return t.name;
  if (t.userId !== null) throw new UserFacingError(TEAM_TAKEN, 'teamMemberId');
  // Una solicitud que quedó abierta de una cuenta anterior no pasa a la cuenta nueva.
  await withdrawOpenRequestForMember(tx, actorId, t, 'ficha_cambiada');
  await tx.update(teamMember).set({ userId, updatedAt: new Date() }).where(eq(teamMember.id, teamMemberId));
  return t.name;
}

/** Inserta sin revisar permisos. Solo para createMember y los scripts. Nunca sin puesto (spec, «Sin puesto»). */
export async function insertMember(
  db: Db,
  input: { name: string; email: string; role: string; permissions: PermissionKey[]; teamMemberId?: string | null },
  actorId: string | null,
) {
  const email = input.email.trim().toLowerCase();
  const dup = await db.select({ id: user.id }).from(user).where(eq(user.email, email)).limit(1);
  if (dup.length) throw new UserFacingError(DUPLICATE_EMAIL, 'email');
  const id = randomUUID();
  try {
    await db.transaction(async (tx) => {
      await tx.insert(user).values({ id, name: input.name, email, role: input.role, active: true, emailVerified: false });
      if (input.permissions.length) {
        await tx.insert(userPermission).values(input.permissions.map((k) => ({ userId: id, permissionKey: k })));
      }
      if (input.teamMemberId) await claimTeamMember(tx, actorId, id, input.teamMemberId);
      // El nombre del puesto sale de la tabla (spec, «Sale lo fijo»: la bitácora lee la tabla).
      const [p] = await tx.select({ nombre: puesto.nombre }).from(puesto).where(eq(puesto.clave, input.role));
      await logAudit(tx, { actorId, action: 'cuenta.crear', entity: 'user', entityId: id, summary: `Agregó a ${input.name} (${p?.nombre ?? input.role})` });
    });
  } catch (err) {
    if (isUniqueViolation(err)) throw new UserFacingError(DUPLICATE_EMAIL, 'email');
    throw err;
  }
  return id;
}

export async function createMember(db: Db, actor: Actor, raw: MemberInput, deps: InviteDeps) {
  assertCan(actor, 'cuentas.gestionar');
  const input = parseInput(memberInput, raw);
  const id = await insertMember(db, input, actor.id);
  let inviteSent = true;
  try {
    await deps.sendInvite(input.email);
  } catch (err) {
    console.error('No se pudo mandar la invitación', err);
    inviteSent = false;
  }
  return { id, inviteSent };
}

export async function updateMember(db: Db, actor: Actor, targetId: string, raw: { name: string; role: string }) {
  assertCan(actor, 'cuentas.gestionar');
  const input = parseInput(z.object({ name: nameSchema, role: roleSchema }), raw);
  await db.transaction(async (tx) => {
    const target = await findUser(tx, targetId);
    await tx.update(user).set({ name: input.name, role: input.role, updatedAt: new Date() }).where(eq(user.id, targetId));
    await logAudit(tx, { actorId: actor.id, action: 'cuenta.editar', entity: 'user', entityId: targetId, summary: `Editó los datos de ${target.name}` });
  });
}

export async function setMemberActive(db: Db, actor: Actor, targetId: string, active: boolean) {
  assertCan(actor, 'cuentas.gestionar');
  await db.transaction(async (tx) => {
    await lockAccountAdmin(tx);
    await assertActorStillCan(tx, actor, 'cuentas.gestionar');

    if (!active && targetId === actor.id) throw new UserFacingError('No puedes desactivar tu propia cuenta.');
    const target = await findUser(tx, targetId);
    if (target.active === active) return;
    if (!active && target.active) {
      const perms = await getUserPermissions(tx, targetId);
      if (perms.has('cuentas.gestionar') && (await countActiveHolders(tx, 'cuentas.gestionar', targetId)) === 0) {
        throw new UserFacingError('Tiene que quedar al menos una persona que pueda manejar las cuentas.');
      }
    }

    await tx.update(user).set({ active, updatedAt: new Date() }).where(eq(user.id, targetId));
    if (!active) {
      await tx.delete(session).where(eq(session.userId, targetId));
      await deleteResetTokens(tx, targetId); // los enlaces que ya mandamos dejan de servir
      await deleteEmailChangeTokens(tx, targetId);
      // Su solicitud abierta ya no la puede seguir ni corregir. Orden de bloqueo: ficha y después solicitud.
      const fichas = await tx.select({ id: teamMember.id, name: teamMember.name }).from(teamMember).where(eq(teamMember.userId, targetId)).for('update');
      for (const t of fichas) await withdrawOpenRequestForMember(tx, actor.id, t, 'cuenta_desactivada');
    }
    await logAudit(tx, { actorId: actor.id, action: active ? 'cuenta.reactivar' : 'cuenta.desactivar', entity: 'user', entityId: targetId, summary: `${active ? 'Reactivó' : 'Desactivó'} a ${target.name}` });
  });
}

export async function resendInvite(db: Db, actor: Actor, targetId: string, deps: InviteDeps) {
  assertCan(actor, 'cuentas.gestionar');
  const target = await findUser(db, targetId);
  if (target.emailVerified) throw new UserFacingError('Esta persona ya puso su contraseña.');
  if (!target.active) throw new UserFacingError('Primero reactiva a esta persona.');
  await deps.sendInvite(target.email);
}

export type MemberSummary = { id: string; name: string; email: string; role: string | null; active: boolean; invitationPending: boolean; lastSignInAt: Date | null; createdAt: Date };

/** lastSignInAt lo anota Better Auth al entrar (src/lib/auth.ts); la migración 0009 lo llenó desde las sesiones de antes. */
function toSummary(u: typeof user.$inferSelect): MemberSummary {
  return {
    id: u.id, name: u.name, email: u.email,
    role: u.role,
    active: u.active,
    invitationPending: !u.emailVerified,
    lastSignInAt: u.lastSignInAt,
    createdAt: u.createdAt,
  };
}

export async function listMembers(db: DbOrTx): Promise<(MemberSummary & { permissions: PermissionKey[]; photoKey: string | null })[]> {
  const [rows, perms] = await Promise.all([
    // Con la foto chica que se ve de cada persona: la de su cuenta o, si no, la de su ficha del equipo.
    db.select({ u: user, photoKey: personPhotoKey(user.id) }).from(user).where(eq(user.support, false)).orderBy(asc(user.name)),
    db.select({ userId: userPermission.userId, key: userPermission.permissionKey }).from(userPermission),
  ]);
  const byUser = new Map<string, PermissionKey[]>();
  for (const p of perms) {
    if (!isPermissionKey(p.key)) continue;
    const list = byUser.get(p.userId);
    if (list) list.push(p.key);
    else byUser.set(p.userId, [p.key]);
  }
  return rows.map(({ u, photoKey }) => ({
    ...toSummary(u),
    // «Sin puesto, sin permisos» (`cuentaSinPuesto`): la lista enseña lo que vale, no lo guardado.
    permissions: cuentaSinPuesto(u) ? [] : sortByCatalog(byUser.get(u.id) ?? []),
    photoKey,
  }));
}

/** Las cuentas que el buscador ofrece a quien maneja las cuentas. La de Soporte no sale. */
export async function listSearchAccounts(db: DbOrTx) {
  return db.select({ id: user.id, name: user.name, email: user.email }).from(user).where(eq(user.support, false)).orderBy(asc(user.name));
}

export async function getMember(db: DbOrTx, id: string): Promise<(MemberSummary & { permissions: PermissionKey[]; teamMember: { id: string; name: string } | null; photoKey: string | null }) | null> {
  const [row] = await db.select({ u: user, photoKey: personPhotoKey(user.id) }).from(user).where(eq(user.id, id));
  if (!row || row.u.support) return null;
  const [t] = await db.select({ id: teamMember.id, name: teamMember.name }).from(teamMember).where(eq(teamMember.userId, id));
  return {
    ...toSummary(row.u),
    permissions: [...(await getUserPermissions(db, id))],
    teamMember: t ? { id: t.id, name: t.name } : null,
    photoKey: row.photoKey,
  };
}

/** Cambia (o quita, con null) la ficha del equipo ligada a una cuenta. */
export async function linkTeamMember(db: Db, actor: Actor, userId: string, teamMemberId: string | null) {
  assertCan(actor, 'cuentas.gestionar');
  const id = parseInput(teamMemberIdSchema, teamMemberId);
  try {
    await db.transaction(async (tx) => {
      await lockAccountAdmin(tx);
      await assertActorStillCan(tx, actor, 'cuentas.gestionar');
      // Bloquea la cuenta sin chocar con los avisos y solicitudes que apuntan a ella (esos solo piden FOR KEY SHARE).
      const target = await findUser(tx, userId, true);
      // Las fichas actuales y la nueva se bloquean juntas, en orden de id, para no interbloquearse.
      const locked = await tx
        .select({ id: teamMember.id, name: teamMember.name, userId: teamMember.userId })
        .from(teamMember)
        .where(id ? or(eq(teamMember.userId, userId), eq(teamMember.id, id)) : eq(teamMember.userId, userId))
        .orderBy(asc(teamMember.id))
        .for('update');
      const current = locked.filter((t) => t.userId === userId).map((t) => ({ id: t.id, name: t.name }));
      if (id === null ? current.length === 0 : current.some((t) => t.id === id)) return; // ya estaba así
      // Si la ficha nueva no se puede tomar, la transacción se deshace y la vieja (y su solicitud) se quedan igual.
      for (const t of current) {
        await withdrawOpenRequestForMember(tx, actor.id, t, 'ficha_cambiada');
        await tx.update(teamMember).set({ userId: null, updatedAt: new Date() }).where(eq(teamMember.id, t.id));
      }
      if (id) {
        const name = await claimTeamMember(tx, actor.id, userId, id);
        await logAudit(tx, { actorId: actor.id, action: 'cuenta.ligar_ficha', entity: 'user', entityId: userId, summary: `Ligó la cuenta de ${target.name} con la ficha de ${name}` });
      } else {
        await logAudit(tx, { actorId: actor.id, action: 'cuenta.quitar_ficha', entity: 'user', entityId: userId, summary: `Quitó la ficha del equipo de ${target.name}` });
      }
    });
  } catch (err) {
    // team_member.user_id es único: otra pestaña ligó esta cuenta a otra ficha al mismo tiempo.
    if (isUniqueViolation(err)) throw new UserFacingError(TEAM_CHANGED, 'teamMemberId');
    throw err;
  }
}

/** Fichas sin cuenta (más la de `userId`, si tiene), sin las quitadas del equipo. Para elegir "¿Cuál es su ficha en el equipo?". */
export async function listLinkableTeamMembers(db: DbOrTx, userId?: string) {
  return db
    .select({ id: teamMember.id, name: teamMember.name })
    .from(teamMember)
    .where(and(isNull(teamMember.removedAt), userId ? or(isNull(teamMember.userId), eq(teamMember.userId, userId)) : isNull(teamMember.userId)))
    .orderBy(asc(teamMember.name));
}
