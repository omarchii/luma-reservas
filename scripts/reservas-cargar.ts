import './_env';
import { closeDb, db } from '../src/db';
import { armarHorizonte, generateSessionsIfDue } from '../src/lib/booking/clock';
import { seedBooking } from '../src/lib/booking/seed';
import { UserFacingError } from '../src/lib/errors';
import { seedLegalTexts } from '../src/lib/legal/texts';

async function main() {
  try {
    const r = await seedBooking(db);
    const legal = await seedLegalTexts(db);
    const now = new Date();
    // Con un horario recién cargado se crean todas las del horizonte (hoy + abreDias + 7), aunque el reloj ya hubiera
    // pasado sin horario, y `clases_hasta` queda en lo armado (`armarHorizonte`). Si ya había horario, solo las fechas que
    // el reloj aún no creó: las ya creadas solo cambian por el equipo y por guardar el horario (plan de la 2b, decisión 6).
    const classes = r.slots > 0 ? await armarHorizonte(db, now) : await generateSessionsIfDue(db, now);
    console.log(
      `Reservas al día. Se agregaron: ${r.reformers} reformers, ${r.types} paquetes, ${r.slots} horas del horario y ${classes} clases nuevas${r.rules ? ', más las reglas de arranque' : ''}${legal ? ', más los textos legales' : ''}.`,
    );
  } finally {
    await closeDb();
  }
}

main().catch((error) => {
  console.error(error instanceof UserFacingError ? error.message : error);
  process.exit(1);
});
