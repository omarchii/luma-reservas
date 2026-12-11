import { generateRandomString } from 'better-auth/crypto';
import { and, eq, gt, ne, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Db, DbOrTx } from '@/db';
import { session, user, verification } from '@/db/schema';
import type { InviteDeps } from '@/lib/accounts/service';
import { errorSummary } from '@/lib/alumna/safe-log';
import { isSupportUser, logAudit } from '@/lib/audit';
import type { Auth } from '@/lib/auth';
import type { EmailMessage } from '@/lib/email/drivers';
import { emailAssetsBase } from '@/lib/email/assets';
import { loadEmailFooter } from '@/lib/email/footer';
import { emailChangeEmail, emailChangedEmail } from '@/lib/email/templates';
import { UserFacingError, isUniqueViolation } from '@/lib/errors';
import { assertActorStillCan, assertCan, getUserPermissions, lockAccountAdmin, type Actor } from '@/lib/permissions/service';
import { RESET_LINK_SECONDS } from '@/lib/reset-link-duration';
import { CAMBIO_DE_CORREO, deleteResetTokens, limpiarCambiosDeCorreoVencidos } from '@/lib/reset-tokens';
import { parseInput } from '@/lib/validation';

// Cambiar el correo con el que entra una persona. Quien maneja las cuentas (`cuentas.gestionar`) cambia el de las demás;
// el de quien maneja las cuentas, solo Soporte (decisión 12: por permiso, no por puesto). El correo nuevo se confirma
// desde un enlace que llega ahí: hasta entonces se entra con el de siempre.

export const CONFIRM_EMAIL_PATH = '/confirmar-correo';

const DUPLICATE_EMAIL = 'Ya hay una persona con ese correo.';
export const EMAIL_LINK_DEAD = 'Este enlace ya no sirve. Pide que te manden otro.';
/** El correo de una invitada ya se guardó, pero su invitación no salió (como `INVITACION_NO_SALIO`). */
export const CORREO_SIN_INVITACION = 'El correo ya cambió, pero la invitación no salió. Vuelve a mandarla.';
const ASK_SUPPORT = 'Para cambiar el correo de quien maneja las cuentas, contacta a Soporte.';

const emailInput = z.object({
  email: z.string({ error: 'Revisa los datos.' }).trim().toLowerCase().max(254, 'Revisa el correo, parece que le falta algo.').pipe(z.email('Revisa el correo, parece que le falta algo.')),
});

type Target = { id: string; name: string; email: string; role: string | null; active: boolean; support: boolean; emailVerified: boolean };

/** Quien maneja las cuentas: por su permiso, no por su puesto (decisión 12). «Sin puesto, sin permisos» llega de getUserPermissions. */
async function isManager(db: DbOrTx, u: { id: string }) {
  return (await getUserPermissions(db, u.id)).has('cuentas.gestionar');
}

async function mayChange(db: DbOrTx, actorId: string, target: Target) {
  if (target.support || target.id === actorId) return false;
  return !(await isManager(db, target)) || (await isSupportUser(db, actorId));
}

/** Para la pantalla: ¿quien la ve puede cambiar el correo de esta persona? */
export async function canChangeEmail(db: DbOrTx, actor: Actor, targetId: string): Promise<boolean> {
  if (!actor.permissions.has('cuentas.gestionar')) return false;
  const [t] = await db.select().from(user).where(eq(user.id, targetId));
  return !!t && mayChange(db, actor.id, t);
}

/** En la base: `cambio-correo:{persona}:{quien lo pidió}:{correo nuevo}`. Los ids no llevan ":". */
const valuePrefix = (userId: string) => `${CAMBIO_DE_CORREO}${userId}:`;
const identifier = (token: string) => `${CAMBIO_DE_CORREO}${token}`;

function parseValue(value: string) {
  const m = /^cambio-correo:([^:]+):([^:]+):(.+)$/.exec(value);
  return m ? { userId: m[1], actorId: m[2], email: m[3] } : null;
}

const pendingOf = (userId: string) => sql`starts_with(${verification.value}, ${valuePrefix(userId)})`;

/** Los enlaces que sigan vivos dejan de servir (al mandar otro, o al desactivar la cuenta). */
export async function deleteEmailChangeTokens(db: DbOrTx, userId: string) {
  await db.delete(verification).where(pendingOf(userId));
}

/** El correo que falta confirmar, si hay uno. */
export async function pendingEmailChange(db: DbOrTx, userId: string): Promise<string | null> {
  const [v] = await db.select({ value: verification.value }).from(verification).where(and(pendingOf(userId), gt(verification.expiresAt, new Date())));
  return v ? (parseValue(v.value)?.email ?? null) : null;
}

async function assertFree(db: DbOrTx, email: string, exceptId: string) {
  const [dup] = await db.select({ id: user.id }).from(user).where(and(eq(user.email, email), ne(user.id, exceptId)));
  if (dup) throw new UserFacingError(DUPLICATE_EMAIL, 'email');
}

export type EmailChangeDeps = InviteDeps & { auth: Auth; send: (msg: EmailMessage) => Promise<void> };

/**
 * 'invitacion': todavía no elegía contraseña, así que el correo se cambió y la invitación se mandó al nuevo.
 * 'por_confirmar': se le mandó un enlace al correo nuevo.
 */
export async function requestEmailChange(db: Db, actor: Actor, targetId: string, raw: unknown, deps: EmailChangeDeps): Promise<'invitacion' | 'por_confirmar'> {
  assertCan(actor, 'cuentas.gestionar');
  const { email } = parseInput(emailInput, raw);
  await limpiarCambiosDeCorreoVencidos(db);

  let target: Target;
  try {
    target = await db.transaction(async (tx) => {
      await lockAccountAdmin(tx);
      await assertActorStillCan(tx, actor, 'cuentas.gestionar');
      const [t] = await tx.select().from(user).where(eq(user.id, targetId)).for('no key update');
      if (!t || t.support) throw new UserFacingError('No encontramos a esa persona.');
      if (!(await mayChange(tx, actor.id, t))) throw new UserFacingError(ASK_SUPPORT);
      if (!t.active) throw new UserFacingError('Primero reactiva a esta persona.');
      if (t.email === email) throw new UserFacingError('Ya entra con ese correo.', 'email');
      await assertFree(tx, email, t.id);
      await deleteEmailChangeTokens(tx, t.id);
      if (!t.emailVerified) {
        await deleteResetTokens(tx, t.id); // la invitación al correo equivocado deja de servir
        await tx.update(user).set({ email, updatedAt: new Date() }).where(eq(user.id, t.id));
        await logAudit(tx, { actorId: actor.id, action: 'cuenta.correo', entity: 'user', entityId: t.id, summary: `Cambió el correo de ${t.name}` });
      }
      return t;
    });
  } catch (err) {
    if (isUniqueViolation(err)) throw new UserFacingError(DUPLICATE_EMAIL, 'email');
    throw err;
  }

  if (!target.emailVerified) {
    try {
      await deps.sendInvite(email);
    } catch (err) {
      if (err instanceof UserFacingError) throw err;
      console.error('No se pudo mandar la invitación', errorSummary(err)); // sin sus valores: traen el correo
      throw new UserFacingError(CORREO_SIN_INVITACION);
    }
    return 'invitacion';
  }

  const ctx = await deps.auth.$context;
  const token = generateRandomString(24, 'a-z', 'A-Z', '0-9');
  await ctx.internalAdapter.createVerificationValue({
    identifier: identifier(token),
    value: `${valuePrefix(target.id)}${actor.id}:${email}`,
    expiresAt: new Date(Date.now() + RESET_LINK_SECONDS * 1000),
  });
  const url = `${new URL(ctx.baseURL).origin}${CONFIRM_EMAIL_PATH}?token=${token}`;
  try {
    await deps.send({ to: email, ...emailChangeEmail({ name: target.name, url, footer: await loadEmailFooter(db), assetsBase: emailAssetsBase() }) });
  } catch (err) {
    await deleteEmailChangeTokens(db, target.id);
    throw err;
  }
  return 'por_confirmar';
}

async function findByToken(db: Db, auth: Auth, token: string | null | undefined) {
  if (!token || !/^[A-Za-z0-9]{24}$/.test(token)) return null;
  await limpiarCambiosDeCorreoVencidos(db);
  const ctx = await auth.$context;
  const v = await ctx.internalAdapter.findVerificationValue(identifier(token));
  if (!v || v.expiresAt < new Date()) return null;
  const parsed = parseValue(v.value);
  return parsed ? { rowId: v.id, ...parsed } : null;
}

/** Lo que enseña la página del enlace, o null si ya no sirve. No cambia nada. */
export async function findEmailChange(db: Db, auth: Auth, token: string | null | undefined): Promise<{ name: string; email: string } | null> {
  const found = await findByToken(db, auth, token);
  if (!found) return null;
  const [u] = await db.select({ name: user.name, active: user.active }).from(user).where(eq(user.id, found.userId));
  return u?.active ? { name: u.name, email: found.email } : null;
}

/** Confirma desde el enlace: cambia el correo, cierra sus sesiones y le avisa al correo de antes. */
export async function confirmEmailChange(db: Db, auth: Auth, token: string | null | undefined, send: (msg: EmailMessage) => Promise<void>): Promise<{ email: string }> {
  const found = await findByToken(db, auth, token);
  if (!found) throw new UserFacingError(EMAIL_LINK_DEAD);
  let before: { name: string; email: string };
  try {
    before = await db.transaction(async (tx) => {
      await lockAccountAdmin(tx);
      const [t] = await tx.select().from(user).where(eq(user.id, found.userId)).for('no key update');
      // Se gasta dentro de la transacción: dos toques al mismo enlace cambian el correo una sola vez.
      const used = await tx.delete(verification).where(eq(verification.id, found.rowId)).returning({ id: verification.id });
      if (!t || !t.active || used.length === 0) throw new UserFacingError(EMAIL_LINK_DEAD);
      // Quien lo pidió pudo perder el permiso, o esta persona pudo empezar a manejar las cuentas.
      const [asker] = await tx.select({ active: user.active }).from(user).where(eq(user.id, found.actorId));
      const askerOk = asker?.active && (await getUserPermissions(tx, found.actorId)).has('cuentas.gestionar');
      if (!askerOk || !(await mayChange(tx, found.actorId, t))) throw new UserFacingError(EMAIL_LINK_DEAD);
      await assertFree(tx, found.email, t.id);
      await tx.update(user).set({ email: found.email, updatedAt: new Date() }).where(eq(user.id, t.id));
      await tx.delete(session).where(eq(session.userId, t.id));
      await deleteResetTokens(tx, t.id);
      await logAudit(tx, { actorId: found.actorId, action: 'cuenta.correo', entity: 'user', entityId: t.id, summary: `Cambió el correo de ${t.name}` });
      return { name: t.name, email: t.email };
    });
  } catch (err) {
    if (isUniqueViolation(err)) throw new UserFacingError(DUPLICATE_EMAIL);
    throw err;
  }
  // El cambio ya quedó: si este aviso no sale, solo se anota.
  try {
    await send({ to: before.email, ...emailChangedEmail({ name: before.name, footer: await loadEmailFooter(db), assetsBase: emailAssetsBase() }) });
  } catch (err) {
    console.error(`[correo] no salió el aviso de cambio de correo de la cuenta ${found.userId}`, errorSummary(err)); // sin sus valores: traen el correo
  }
  return { email: found.email };
}
