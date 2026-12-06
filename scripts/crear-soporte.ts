import './_env';
import { parseArgs } from 'node:util';
import { eq } from 'drizzle-orm';
import { closeDb, db } from '../src/db';
import { teamMember, user, userPermission } from '../src/db/schema';
import { permisosDeSoporte } from '../src/lib/permissions/reparto';
import { syncCatalog } from '../src/lib/permissions/service';

const USAGE = 'Uso: pnpm crear-soporte --correo tu@correo.mx  (la cuenta ya debe existir)';

async function main() {
  const { values } = parseArgs({ options: { correo: { type: 'string' } } });
  const email = values.correo?.trim().toLowerCase();
  if (!email) {
    console.error(USAGE);
    process.exit(1);
  }
  await syncCatalog(db);
  const [u] = await db.select({ id: user.id }).from(user).where(eq(user.email, email));
  if (!u) {
    console.error(`No hay ninguna cuenta con ${email}. Créala primero (pnpm crear-duena).`);
    process.exit(1);
  }
  const unlinked = await db.transaction(async (tx) => {
    await tx.update(user).set({ support: true, updatedAt: new Date() }).where(eq(user.id, u.id));
    // Soporte no es del equipo: si tenía una ficha ligada, se suelta (la ficha se queda).
    const fichas = await tx
      .update(teamMember)
      .set({ userId: null, updatedAt: new Date() })
      .where(eq(teamMember.userId, u.id))
      .returning({ name: teamMember.name });
    await tx
      .insert(userPermission)
      // Todos menos los de salud (decisión 11 del plan del panel, 2026-12-06).
      .values(permisosDeSoporte().map((k) => ({ userId: u.id, permissionKey: k })))
      .onConflictDoNothing();
    return fichas.map((f) => f.name);
  });
  if (unlinked.length) console.log(`Se desligó de la ficha del equipo: ${unlinked.join(', ')}.`);
  console.log(`Listo: ${email} es la cuenta de Soporte (oculta para el estudio).`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => closeDb());
