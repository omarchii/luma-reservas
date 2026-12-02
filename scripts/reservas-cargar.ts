import './_env';
import { closeDb, db } from '../src/db';
import { generateSessions } from '../src/lib/booking/clock';
import { seedBooking } from '../src/lib/booking/seed';
import { UserFacingError } from '../src/lib/errors';
import { seedLegalTexts } from '../src/lib/legal/texts';

async function main() {
  try {
    const r = await seedBooking(db);
    const legal = await seedLegalTexts(db);
    const classes = await generateSessions(db, new Date());
    console.log(
      `Reservas al día. Se agregaron: ${r.reformers} reformers, ${r.types} paquetes, ${r.slots} horas del horario y ${classes} clases de los próximos 14 días${r.rules ? ', más las reglas de arranque' : ''}${legal ? ', más los textos legales' : ''}.`,
    );
  } finally {
    await closeDb();
  }
}

main().catch((error) => {
  console.error(error instanceof UserFacingError ? error.message : error);
  process.exit(1);
});
