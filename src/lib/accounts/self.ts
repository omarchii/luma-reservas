import { eq } from 'drizzle-orm';
import { z } from 'zod';
import type { Db, DbOrTx } from '@/db';
import { user } from '@/db/schema';
import { logAudit } from '@/lib/audit';
import { assertCan, type Actor } from '@/lib/permissions/service';
import { parseInput } from '@/lib/validation';

// La misma regla que el nombre en Usuarios (src/lib/accounts/service.ts, nameSchema), dicha en tú.
const nameInput = z.object({
  name: z.string({ error: 'Revisa los datos.' }).trim().min(1, 'Escribe tu nombre.').max(60, 'Tu nombre puede tener hasta 60 letras.'),
});

/**
 * Mi cuenta › Guardar nombre. Solo el nombre de la cuenta (menú, Usuarios, Avisos, registro); la ficha del
 * equipo no cambia. Compara con el nombre de la base, no con el de la sesión, por si alguien más lo cambió.
 */
export async function setMyName(db: Db, actor: Actor, raw: unknown): Promise<string> {
  const { name } = parseInput(nameInput, raw);
  await db.transaction(async (tx) => {
    const [current] = await tx.select({ name: user.name }).from(user).where(eq(user.id, actor.id));
    const before = current?.name ?? actor.name;
    if (name === before) return;
    await tx.update(user).set({ name, updatedAt: new Date() }).where(eq(user.id, actor.id));
    await logAudit(tx, { actorId: actor.id, action: 'cuenta.nombre', entity: 'user', entityId: actor.id, summary: `Cambió su nombre de ${before} a ${name}` });
  });
  return name;
}

/** Lo que Better Auth no guarda: cuándo cambió la contraseña. Lo llaman los ganchos de src/lib/auth.ts. */
export async function markPasswordChanged(db: DbOrTx, userId: string, when = new Date()) {
  await db.update(user).set({ passwordChangedAt: when }).where(eq(user.id, userId));
}

/** Lo de Mi cuenta que no viene en la sesión. */
export async function getAccountExtras(db: DbOrTx, userId: string): Promise<{ passwordChangedAt: Date | null; emailOnRequests: boolean }> {
  const [u] = await db.select({ passwordChangedAt: user.passwordChangedAt, emailOnRequests: user.emailOnRequests }).from(user).where(eq(user.id, userId));
  return u ?? { passwordChangedAt: null, emailOnRequests: true };
}

/** Mi cuenta › Avisos por correo: si le llega correo cuando una coach propone un cambio. Devuelve cómo quedó. */
export async function setEmailOnRequests(db: Db, actor: Actor, on: boolean): Promise<boolean> {
  assertCan(actor, 'perfil.aprobar');
  const value = on === true;
  await db.transaction(async (tx) => {
    await tx.update(user).set({ emailOnRequests: value }).where(eq(user.id, actor.id));
    await logAudit(tx, {
      actorId: actor.id,
      action: 'cuenta.avisos',
      entity: 'user',
      entityId: actor.id,
      summary: value ? 'Encendió el correo de las propuestas' : 'Apagó el correo de las propuestas',
    });
  });
  return value;
}
