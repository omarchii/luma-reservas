import './_env';
import { closeDb, db } from '../src/db';
import { generateSessions } from '../src/lib/booking/clock';
import { seedBooking } from '../src/lib/booking/seed';

async function main() {
  const r = await seedBooking(db);
  const classes = await generateSessions(db, new Date());
  await closeDb();
  console.log(
    `Reservas al día. Se agregaron: ${r.reformers} reformers, ${r.types} paquetes, ${r.slots} horas del horario y ${classes} clases de los próximos 14 días${r.rules ? ', más las reglas de arranque' : ''}.`,
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
