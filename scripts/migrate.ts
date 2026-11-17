import './_env';
import { closeDb, databaseUrl, db } from '../src/db';
import { runMigrations } from '../src/db/migrate';

async function main() {
  await runMigrations(db, databaseUrl());
  await closeDb();
  console.log('Base de datos al día.');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
