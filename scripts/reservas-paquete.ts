import './_env';
import { randomUUID } from 'node:crypto';
import { parseArgs } from 'node:util';
import { asc, eq } from 'drizzle-orm';
import { closeDb, db } from '../src/db';
import { packageType, student } from '../src/db/schema';
import { balanceOf } from '../src/lib/booking/core';
import { MuestraOtraCuentaError, muestraOtraCuenta } from '../src/lib/booking/muestra';
import { grantPackage } from '../src/lib/booking/packages';
import { isRealDate } from '../src/lib/booking/time';
import { UserFacingError } from '../src/lib/errors';

const USAGE = 'Uso: pnpm reservas:paquete --correo sofia@correo.mx --paquete 12 [--nombre "Sofía Martínez"] [--desde 2026-12-01]';

async function main() {
  const { values } = parseArgs({
    options: {
      correo: { type: 'string' },
      paquete: { type: 'string' },
      nombre: { type: 'string' }, // solo hace falta si la alumna todavía no existe
      desde: { type: 'string' }, // día en que empieza; por omisión, hoy (o en fila detrás del que ya tiene, regla 1)
    },
  });
  const email = values.correo?.trim().toLowerCase();
  const typeKey = values.paquete?.trim();
  const startsOn = values.desde?.trim();

  try {
    if (!email || !typeKey) throw new UserFacingError(USAGE);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new UserFacingError(`El correo "${email}" no parece válido.\n${USAGE}`);
    if (startsOn !== undefined && !isRealDate(startsOn)) {
      throw new UserFacingError(`La fecha "${startsOn}" no es un día válido. Escríbela como 2026-12-01.\n${USAGE}`);
    }

    // El paquete se revisa antes de crear a la alumna, para no dejarla creada si no se le puede dar.
    const keys = (await db.select({ key: packageType.key }).from(packageType).orderBy(asc(packageType.sortOrder))).map((t) => t.key);
    if (keys.length === 0) throw new UserFacingError('Todavía no hay paquetes. Corre primero pnpm reservas:cargar.');
    if (!keys.includes(typeKey)) throw new UserFacingError(`No hay ningún paquete "${typeKey}". Paquetes: ${keys.join(', ')}.`);

    let [who] = await db.select({ id: student.id, name: student.name }).from(student).where(eq(student.email, email));
    if (!who) {
      const name = values.nombre?.trim();
      if (!name) throw new UserFacingError(`No hay ninguna alumna con el correo ${email}. Para crearla, agrega --nombre "Su nombre".`);
      who = { id: randomUUID(), name };
      await db.insert(student).values({ ...who, email });
    }
    const packageId = await grantPackage(db, { kind: 'sistema' }, { studentId: who.id, typeKey, startsOn }, new Date());
    console.log(`Listo: ${who.name} tiene su paquete "${typeKey}" (saldo: ${await balanceOf(db, packageId)}).`);
  } finally {
    await closeDb();
  }
}

main().catch((error) => {
  // Quien corre el script es del equipo: con la muestra ya tomada por otra cuenta de su celular, le dice cuál.
  if (error instanceof MuestraOtraCuentaError) console.error(muestraOtraCuenta(error.otra.nombre));
  else console.error(error instanceof UserFacingError ? error.message : error);
  process.exit(1);
});
