import './_env';
import { randomUUID } from 'node:crypto';
import { parseArgs } from 'node:util';
import { eq } from 'drizzle-orm';
import { closeDb, db } from '../src/db';
import { account, user } from '../src/db/schema';
import { insertMember } from '../src/lib/accounts/service';
import { auth } from '../src/lib/auth';
import { UserFacingError } from '../src/lib/errors';
import { sendInvite } from '../src/lib/invite';
import { getRoleTemplate, syncCatalog } from '../src/lib/permissions/service';

const USAGE = 'Uso: pnpm crear-duena --nombre "Ximena" --correo ximena@correo.mx [--contrasena x]';

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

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
  const password = values.contrasena;
  if (!name || !email) fail(USAGE);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(`El correo "${email}" no parece válido.\n${USAGE}`);

  // Todo se revisa antes de crear a la persona, para no dejar una dueña a medias.
  if (password !== undefined) {
    if (process.env.NODE_ENV === 'production') {
      fail('En producción no se pone contraseña desde aquí. Quita --contrasena y le llegará la invitación por correo.');
    }
    const { minPasswordLength, maxPasswordLength } = (await auth.$context).password.config;
    if (password.length < minPasswordLength || password.length > maxPasswordLength) {
      fail(`La contraseña debe tener de ${minPasswordLength} a ${maxPasswordLength} caracteres.`);
    }
  }

  try {
    await syncCatalog(db);
    const id = await insertMember(db, { name, email, role: 'duena', permissions: await getRoleTemplate(db, 'duena') }, null);

    if (password !== undefined) {
      // Misma forma que la cuenta que crea Better Auth al poner contraseña (providerId 'credential', accountId = userId).
      const hash = await (await auth.$context).password.hash(password);
      await db.transaction(async (tx) => {
        await tx.insert(account).values({ id: randomUUID(), accountId: id, providerId: 'credential', userId: id, password: hash });
        await tx.update(user).set({ emailVerified: true, updatedAt: new Date() }).where(eq(user.id, id));
      });
      console.log(`Listo: ${email} ya puede entrar con su contraseña.`);
    } else {
      try {
        await sendInvite(email);
      } catch (error) {
        console.error(`Se creó la cuenta de ${email}, pero no se pudo mandar la invitación.`);
        console.error('Revisa la configuración del correo y vuelve a mandarla desde el admin.');
        throw error;
      }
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
