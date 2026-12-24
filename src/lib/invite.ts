import { generateRandomString } from 'better-auth/crypto';
import { eq } from 'drizzle-orm';
import { db as defaultDb, type Db } from '@/db';
import { user } from '@/db/schema';
import { auth as defaultAuth, type Auth } from '@/lib/auth';
import { ESPERANDO, mandarAcceso } from '@/lib/email/acceso';
import type { EmailMessage } from '@/lib/email/drivers';
import { emailAssetsBase } from '@/lib/email/assets';
import { loadEmailFooter } from '@/lib/email/footer';
import { accountEmail } from '@/lib/email/templates';
import { UserFacingError } from '@/lib/errors';
import { RESET_LINK_SECONDS } from '@/lib/reset-link-duration';
import { deleteTokensById, resetTokenIds } from '@/lib/reset-tokens';

// Sin `import 'server-only'`: también lo usa el script crear-duena, que corre fuera de Next.

export const SET_PASSWORD_PATH = '/poner-contrasena';

export type InviteSenderDeps = { db: Db; auth: Auth; send: (msg: EmailMessage) => Promise<void> };

/**
 * Manda la invitación (o el cambio de contraseña, si ya tiene una) y lanza un error si el correo
 * no sale. Hace lo mismo que /request-password-reset de Better Auth 1.7, que en cambio
 * atrapa los errores del envío:
 *   token `generateId(24)` (a-z, A-Z, 0-9), identificador `reset-password:${token}`, guardado con hash
 *   (createVerificationValue aplica verification.storeIdentifier),
 *   valor = id de la persona, vence en resetPasswordTokenExpiresIn,
 *   enlace `${baseURL}/reset-password/${token}?callbackURL=${encodeURIComponent(destino)}`.
 * Solo queda guardado el enlace de un correo que salió (de ahí sale «La invitación se mandó hoy»): si no sale, se borra el
 * nuevo y el de antes, que sí le llegó, sigue sirviendo. Vale para agregar, volver a mandar, volver a invitar y cambiar el correo.
 */
export function createInviteSender(deps: InviteSenderDeps) {
  return async function sendInvite(email: string): Promise<void> {
    const normalized = email.trim().toLowerCase();
    const [u] = await deps.db.select().from(user).where(eq(user.email, normalized)).limit(1);
    if (!u) throw new UserFacingError('No encontramos a esa persona.');
    if (!u.active) throw new UserFacingError('Primero reactiva a esta persona.');

    const ctx = await deps.auth.$context;
    const anteriores = await resetTokenIds(deps.db, u.id);
    const token = generateRandomString(24, 'a-z', 'A-Z', '0-9');
    const seconds = ctx.options.emailAndPassword?.resetPasswordTokenExpiresIn ?? RESET_LINK_SECONDS;
    const nuevo = await ctx.internalAdapter.createVerificationValue({
      identifier: `reset-password:${token}`,
      value: u.id,
      expiresAt: new Date(Date.now() + seconds * 1000),
    });
    const url = `${ctx.baseURL}/reset-password/${token}?callbackURL=${encodeURIComponent(SET_PASSWORD_PATH)}`;
    try {
      const footer = await loadEmailFooter(deps.db);
      await deps.send({ to: u.email, ...accountEmail({ kind: u.emailVerified ? 'reset' : 'invite', name: u.name, url, footer, assetsBase: emailAssetsBase() }) });
    } catch (err) {
      await deleteTokensById(deps.db, [nuevo.id]);
      throw err;
    }
    // Reenviar anula los enlaces anteriores: solo los que había al empezar, para no llevarse el de otro envío a la vez.
    await deleteTokensById(deps.db, anteriores);
  };
}

export const sendInvite = createInviteSender({ db: defaultDb, auth: defaultAuth, send: (msg) => mandarAcceso(defaultDb, msg, ESPERANDO) });
