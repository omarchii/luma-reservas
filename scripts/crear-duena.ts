import './_env';
import { randomUUID } from 'node:crypto';
import { parseArgs } from 'node:util';
import { eq } from 'drizzle-orm';
import { closeDb, db } from '../src/db';
import { account, user } from '../src/db/schema';
import { insertMember } from '../src/lib/accounts/service';
import { auth } from '../src/lib/auth';
import { UserFacingError } from '../src/lib/errors';
import { getRoleTemplate, syncCatalog } from '../src/lib/permissions/service';

const USAGE = 'Uso: pnpm crear-duena --nombre "Ximena" --correo ximena@correo.mx [--contrasena x]';

async function main() {
  const { values } = parseArgs({
    options: {
      nombre: { type: 'string' },
      correo: { type: 'string' },
      contrasena: { type: 'string' }, // solo para pruebas locales
    },
  });
  const name = values.nombre?.trim();
  const email = values.correo?.trim().toLowerCase();
  if (!name || !email) {
    console.error(USAGE);
    process.exit(1);
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    console.error(`El correo "${email}" no parece válido.\n${USAGE}`);
    process.exit(1);
  }

  try {
    await syncCatalog(db);
    const id = await insertMember(db, { name, email, role: 'duena', permissions: await getRoleTemplate(db, 'duena') }, null);

    if (values.contrasena !== undefined) {
      const ctx = await auth.$context;
      const { minPasswordLength, maxPasswordLength } = ctx.password.config;
      if (values.contrasena.length < minPasswordLength || values.contrasena.length > maxPasswordLength) {
        throw new UserFacingError(`La contraseña debe tener de ${minPasswordLength} a ${maxPasswordLength} caracteres.`);
      }
      // Misma forma que la cuenta que crea Better Auth al poner contraseña (providerId 'credential', accountId = userId).
      const hash = await ctx.password.hash(values.contrasena);
      await db.transaction(async (tx) => {
        await tx.insert(account).values({ id: randomUUID(), accountId: id, providerId: 'credential', userId: id, password: hash });
        await tx.update(user).set({ emailVerified: true, updatedAt: new Date() }).where(eq(user.id, id));
      });
      console.log(`Listo: ${email} ya puede entrar con su contraseña.`);
    } else {
      await auth.api.requestPasswordReset({ body: { email, redirectTo: '/poner-contrasena' } });
      console.log(`Listo: se mandó la invitación a ${email}.`);
    }
  } finally {
    await closeDb();
  }
}

main().catch((error) => {
  console.error(error instanceof UserFacingError ? error.message : error);
  process.exit(1);
});
