import { eq, inArray } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { verification } from '@/db/schema';

/**
 * Borra los enlaces de invitación o de cambio de contraseña que sigan vivos para una persona.
 * Better Auth 1.7 guarda el identificador con hash (storeIdentifier: 'hashed'), así que ya no se puede
 * buscar por "reset-password:". Se busca por el valor, que es el id de la persona. En este sistema
 * `verification` guarda esos enlaces y los de cambio de correo, que llevan otro valor (src/lib/accounts/email-change.ts).
 * Si algún día se activa two-factor o la confirmación para borrar cuenta, este borrado por `value` también
 * se llevaría esas filas: habría que acotarlo por tipo de identificador.
 */
export async function deleteResetTokens(db: DbOrTx, userId: string) {
  await db.delete(verification).where(eq(verification.value, userId));
}

/** Los enlaces que una persona tiene guardados ahora (los mismos que borra `deleteResetTokens`). */
export async function resetTokenIds(db: DbOrTx, userId: string): Promise<string[]> {
  return (await db.select({ id: verification.id }).from(verification).where(eq(verification.value, userId))).map((v) => v.id);
}

/** Borra solo esos enlaces. */
export async function deleteTokensById(db: DbOrTx, ids: string[]) {
  if (ids.length) await db.delete(verification).where(inArray(verification.id, ids));
}
