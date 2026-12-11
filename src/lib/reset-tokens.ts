import { and, eq, inArray, lt, sql } from 'drizzle-orm';
import type { Db, DbOrTx } from '@/db';
import { user, verification } from '@/db/schema';
import { errorSummary } from '@/lib/alumna/safe-log';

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

/**
 * Las personas con un enlace guardado, vivo o vencido. En una que todavía no pone su contraseña quiere decir que su
 * invitación sí salió: el de un correo que no salió se borra (`sendInvite`) y el vencido se queda (`disableCleanup`, auth.ts).
 */
export async function personasConEnlace(db: DbOrTx): Promise<Set<string>> {
  const filas = await db.selectDistinct({ de: verification.value }).from(verification).innerJoin(user, eq(user.id, verification.value));
  return new Set(filas.map((f) => f.de));
}

/** Con qué empieza el valor de un enlace de cambio de correo (src/lib/accounts/email-change.ts). */
export const CAMBIO_DE_CORREO = 'cambio-correo:';

/**
 * Borra los cambios de correo vencidos, de cualquiera: traen escrito un correo que nunca se confirmó. Antes los borraba
 * Better Auth al buscar un enlace; con `disableCleanup` (auth.ts) ya no borra nada vencido, así que se llama en esos mismos
 * momentos. Nunca lanza: si falla, lo que se estaba haciendo sigue y otro lo borrará. Fuera de una transacción: dentro, una
 * falla la tumbaría.
 */
export async function limpiarCambiosDeCorreoVencidos(db: Db): Promise<void> {
  try {
    await db.delete(verification).where(and(lt(verification.expiresAt, new Date()), sql`starts_with(${verification.value}, ${CAMBIO_DE_CORREO})`));
  } catch (err) {
    console.error('No se pudieron borrar los cambios de correo vencidos', errorSummary(err)); // sin sus valores
  }
}
