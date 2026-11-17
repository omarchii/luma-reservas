import './_env';
import { randomUUID } from 'node:crypto';
import { rmSync } from 'node:fs';
import { eq } from 'drizzle-orm';

const URL = 'pglite:./.pglite-e2e';
const PASSWORD = 'prueba-e2e-123';

async function main() {
  // El `db` es perezoso: se crea con la primera consulta, así que basta fijar la variable antes.
  process.env.DATABASE_URL = URL;
  rmSync('.pglite-e2e', { recursive: true, force: true });

  const { closeDb, db } = await import('../src/db');
  const { runMigrations } = await import('../src/db/migrate');
  const { account, user } = await import('../src/db/schema');
  const { insertMember } = await import('../src/lib/accounts/service');
  const { getRoleTemplate, syncCatalog } = await import('../src/lib/permissions/service');
  const { auth } = await import('../src/lib/auth');
  const { notifyUsers } = await import('../src/lib/notifications/service');

  try {
    await runMigrations(db, URL);
    await syncCatalog(db);
    const hash = await (await auth.$context).password.hash(PASSWORD);
    for (const [name, email, role] of [
      ['Ximena', 'ximena@prueba.mx', 'duena'],
      ['Coach Prueba', 'coach@prueba.mx', 'coach'],
    ] as const) {
      const id = await insertMember(db, { name, email, role, permissions: await getRoleTemplate(db, role) }, null);
      await db.transaction(async (tx) => {
        await tx.insert(account).values({ id: randomUUID(), accountId: id, providerId: 'credential', userId: id, password: hash });
        await tx.update(user).set({ emailVerified: true, updatedAt: new Date() }).where(eq(user.id, id));
      });
      // Dos avisos para la coach: los usa la prueba de la campanita (avisos.spec.ts).
      if (role === 'coach') {
        await notifyUsers(db, [id], { message: 'Tu foto ya está en la web.', href: '/panel' });
        await notifyUsers(db, [id], { message: 'Revisa tu horario de la semana.', href: '/panel/avisos' });
      }
    }
  } finally {
    await closeDb();
  }
  console.log('Base de prueba lista.');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
