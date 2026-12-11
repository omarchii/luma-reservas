import type { Db } from '@/db';
import type { Auth } from '@/lib/auth';
import { limpiarCambiosDeCorreoVencidos } from '@/lib/reset-tokens';

export type ResetLinkPerson = { name: string; email: string };

/**
 * A quién pertenece un enlace de invitación o de cambio de contraseña, o null si ya no sirve
 * (no existe, venció o ya se usó). Busca igual que /reset-password de Better Auth: el identificador
 * `reset-password:${token}` pasa por el mismo hash (storeIdentifier: 'hashed') dentro de internalAdapter.
 * Con esto Elegir contraseña saluda por su nombre y, si el enlace venció, lo dice antes de que escriba.
 */
export async function findResetLinkPerson(db: Db, auth: Auth, token: string | null | undefined): Promise<ResetLinkPerson | null> {
  if (!token || !/^[A-Za-z0-9]{1,64}$/.test(token)) return null;
  await limpiarCambiosDeCorreoVencidos(db);
  const ctx = await auth.$context;
  const v = await ctx.internalAdapter.findVerificationValue(`reset-password:${token}`);
  if (!v || v.expiresAt < new Date()) return null;
  const u = await ctx.internalAdapter.findUserById(v.value);
  if (!u) return null;
  return { name: u.name, email: u.email };
}
