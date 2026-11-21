import './_env';
import { parseArgs } from 'node:util';
import { eq } from 'drizzle-orm';
import { closeDb, db } from '../src/db';
import { user, userPermission } from '../src/db/schema';
import { PERMISSION_CATALOG } from '../src/lib/permissions/catalog';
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
  await db.transaction(async (tx) => {
    await tx.update(user).set({ support: true, updatedAt: new Date() }).where(eq(user.id, u.id));
    await tx
      .insert(userPermission)
      .values(PERMISSION_CATALOG.map((p) => ({ userId: u.id, permissionKey: p.key })))
      .onConflictDoNothing();
  });
  console.log(`Listo: ${email} es la cuenta de Soporte (oculta para el estudio).`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => closeDb());
