import { and, eq, like } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { verification } from '@/db/schema';

/**
 * Borra los enlaces de invitación o de cambio de contraseña que sigan vivos para una persona.
 * Better Auth 1.7 los guarda en `verification` con identificador `reset-password:${token}` (texto plano,
 * mientras no se active `verification.storeIdentifier`) y valor = id de la persona.
 */
export async function deleteResetTokens(db: DbOrTx, userId: string) {
  await db.delete(verification).where(and(like(verification.identifier, 'reset-password:%'), eq(verification.value, userId)));
}
