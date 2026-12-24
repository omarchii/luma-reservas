import { symmetricDecrypt } from 'better-auth/crypto';
import { and, desc, eq, gt } from 'drizzle-orm';
import type { Db } from '@/db';
import { studentVerification } from '@/db/schema';

type Clave = Parameters<typeof symmetricDecrypt>[0]['key'];

/**
 * Un código no salió: si hay otro vigente de antes, se borra solo el nuevo y vuelve a servir aquel (Better Auth revisa el más
 * nuevo). Si no hay otro, se queda: no le estorba a ninguno. Se busca por su número porque su fila cambia de id si mientras
 * tanto se prueba un código; en ese caso Better Auth ya borró los de antes.
 */
export async function olvidarCodigo(db: Db, clave: Clave, identifier: string, otp: string): Promise<void> {
  const filas = await db
    .select({ id: studentVerification.id, value: studentVerification.value })
    .from(studentVerification)
    .where(and(eq(studentVerification.identifier, identifier), gt(studentVerification.expiresAt, new Date())))
    .orderBy(desc(studentVerification.createdAt));
  if (filas.length < 2) return;
  for (const f of filas) {
    // `<código cifrado>:<intentos>` (better-auth/dist/plugins/email-otp).
    if ((await symmetricDecrypt({ key: clave, data: f.value.slice(0, f.value.lastIndexOf(':')) })) !== otp) continue;
    await db.delete(studentVerification).where(eq(studentVerification.id, f.id));
    return;
  }
}
