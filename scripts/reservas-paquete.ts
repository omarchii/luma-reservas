import './_env';
import { randomUUID } from 'node:crypto';
import { parseArgs } from 'node:util';
import { eq } from 'drizzle-orm';
import { closeDb, db } from '../src/db';
import { student } from '../src/db/schema';
import { balanceOf } from '../src/lib/booking/core';
import { grantPackage } from '../src/lib/booking/packages';
import { UserFacingError } from '../src/lib/errors';

const USAGE = 'Uso: pnpm reservas:paquete --correo sofia@correo.mx --paquete 12 [--nombre "Sofía Martínez"] [--desde 2026-12-01]\nPaquetes: muestra, suelta, 8, 12, 16, ilimitado.';

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

async function main() {
  const { values } = parseArgs({
    options: {
      correo: { type: 'string' },
      paquete: { type: 'string' },
      nombre: { type: 'string' }, // solo hace falta si la alumna todavía no existe
      desde: { type: 'string' }, // día en que empieza; por omisión, hoy
    },
  });
  const email = values.correo?.trim().toLowerCase();
  const typeKey = values.paquete?.trim();
  if (!email || !typeKey) fail(USAGE);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(`El correo "${email}" no parece válido.\n${USAGE}`);
  if (values.desde && !/^\d{4}-\d{2}-\d{2}$/.test(values.desde)) fail(`La fecha "${values.desde}" va como 2026-12-01.\n${USAGE}`);

  try {
    let [who] = await db.select({ id: student.id, name: student.name }).from(student).where(eq(student.email, email));
    if (!who) {
      const name = values.nombre?.trim();
      if (!name) fail(`No hay ninguna alumna con el correo ${email}. Para crearla, agrega --nombre "Su nombre".`);
      who = { id: randomUUID(), name };
      await db.insert(student).values({ ...who, email });
    }
    const packageId = await grantPackage(db, { kind: 'sistema' }, { studentId: who.id, typeKey, startsOn: values.desde }, new Date());
    console.log(`Listo: ${who.name} tiene su paquete "${typeKey}" (saldo: ${await balanceOf(db, packageId)}).`);
  } catch (err) {
    if (err instanceof UserFacingError) fail(err.message);
    throw err;
  } finally {
    await closeDb();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
