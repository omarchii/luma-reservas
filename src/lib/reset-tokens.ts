import { eq } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { verification } from '@/db/schema';

/**
 * Borra los enlaces de invitación o de cambio de contraseña que sigan vivos para una persona.
 * Better Auth 1.7 guarda el identificador con hash (storeIdentifier: 'hashed'), así que ya no se puede
 * buscar por "reset-password:". Se busca por el valor, que es el id de la persona. En este sistema
 * `verification` solo guarda esos enlaces: no hay verificación de correo ni códigos.
 */
export async function deleteResetTokens(db: DbOrTx, userId: string) {
  await db.delete(verification).where(eq(verification.value, userId));
}
