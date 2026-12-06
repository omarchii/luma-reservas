import './_env';
import { parseArgs } from 'node:util';
import { eq } from 'drizzle-orm';
import { closeDb, db } from '../src/db';
import { user } from '../src/db/schema';
import { volverSoporte } from '../src/lib/permissions/reparto';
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
  // Todos los permisos menos los de salud (decisión 11 del plan del panel, 2026-12-06); si los traía, se le quitan.
  const unlinked = await volverSoporte(db, u.id);
  if (unlinked.length) console.log(`Se desligó de la ficha del equipo: ${unlinked.join(', ')}.`);
  console.log(`Listo: ${email} es la cuenta de Soporte (oculta para el estudio).`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => closeDb());
