import { randomUUID } from 'node:crypto';
import { asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import type { Db, DbOrTx } from '@/db';
import { session, user, userPermission } from '@/db/schema';
import { logAudit } from '@/lib/audit';
import { UserFacingError } from '@/lib/errors';
import { deleteResetTokens } from '@/lib/reset-tokens';
import { PERMISSION_CATALOG, ROLE_KEYS, ROLE_LABELS, isPermissionKey, type PermissionKey, type RoleKey } from '@/lib/permissions/catalog';
import {
  assertActorStillCan,
  assertCan,
  countActiveHolders,
  getUserPermissions,
  lockAccountAdmin,
  type Actor,
} from '@/lib/permissions/service';

export type InviteDeps = { sendInvite: (email: string) => Promise<void> };

const DUPLICATE_EMAIL = 'Ya hay una persona con ese correo.';

const nameSchema = z.string({ error: 'Revisa los datos.' }).trim().min(1, 'Escribe su nombre.').max(60, 'El nombre puede tener hasta 60 letras.');
const roleSchema = z.enum(ROLE_KEYS, { error: 'Elige un rol.' });

const memberInput = z.object({
  name: nameSchema,
  email: z.string({ error: 'Revisa los datos.' }).trim().toLowerCase().max(254, 'Revisa el correo, parece que le falta algo.').pipe(z.email('Revisa el correo, parece que le falta algo.')),
  role: roleSchema,
  permissions: z.array(z.string(), { error: 'Revisa los datos.' }).max(PERMISSION_CATALOG.length, 'Revisa los datos.').transform((arr) => [...new Set(arr.filter(isPermissionKey))]),
});
export type MemberInput = z.input<typeof memberInput>;

function parse<T extends z.ZodType>(schema: T, raw: unknown): z.output<T> {
  const r = schema.safeParse(raw);
  if (!r.success) {
    const issue = r.error.issues[0];
    const field = typeof issue?.path[0] === 'string' ? issue.path[0] : undefined;
    throw new UserFacingError(issue?.message ?? 'Revisa los datos.', field);
  }
  return r.data;
}

async function findUser(db: DbOrTx, id: string) {
  const [u] = await db.select().from(user).where(eq(user.id, id));
  if (!u) throw new UserFacingError('No encontramos a esa persona.');
  return u;
}

export function isUniqueViolation(err: unknown): boolean {
  let e: unknown = err;
  for (let i = 0; e && i < 4; i++) {
    if ((e as { code?: unknown }).code === '23505') return true;
    e = (e as { cause?: unknown }).cause;
  }
  return false;
}

/** Inserta sin revisar permisos. Solo para createMember y el script crear-duena. */
export async function insertMember(
  db: Db,
  input: { name: string; email: string; role: RoleKey; permissions: PermissionKey[] },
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
      await logAudit(tx, { actorId, action: 'cuenta.crear', entity: 'user', entityId: id, summary: `Agregó a ${input.name} (${ROLE_LABELS[input.role]})` });
    });
  } catch (err) {
    if (isUniqueViolation(err)) throw new UserFacingError(DUPLICATE_EMAIL, 'email');
    throw err;
  }
  return id;
}

export async function createMember(db: Db, actor: Actor, raw: MemberInput, deps: InviteDeps) {
  assertCan(actor, 'cuentas.gestionar');
  const input = parse(memberInput, raw);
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

export async function updateMember(db: Db, actor: Actor, targetId: string, raw: { name: string; role: RoleKey }) {
  assertCan(actor, 'cuentas.gestionar');
  const input = parse(z.object({ name: nameSchema, role: roleSchema }), raw);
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

export type MemberSummary = { id: string; name: string; email: string; role: RoleKey | null; active: boolean; invitationPending: boolean };

function toSummary(u: typeof user.$inferSelect): MemberSummary {
  return {
    id: u.id, name: u.name, email: u.email,
    role: (ROLE_KEYS as readonly string[]).includes(u.role ?? '') ? (u.role as RoleKey) : null,
    active: u.active,
    invitationPending: !u.emailVerified,
  };
}

export async function listMembers(db: DbOrTx): Promise<MemberSummary[]> {
  const rows = await db.select().from(user).orderBy(asc(user.name));
  return rows.map(toSummary);
}

export async function getMember(db: DbOrTx, id: string): Promise<(MemberSummary & { permissions: PermissionKey[] }) | null> {
  const [u] = await db.select().from(user).where(eq(user.id, id));
  if (!u) return null;
  return { ...toSummary(u), permissions: [...(await getUserPermissions(db, id))] };
}
