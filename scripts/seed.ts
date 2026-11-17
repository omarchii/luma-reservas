import './_env';
import { closeDb, db } from '../src/db';
import { syncCatalog } from '../src/lib/permissions/service';

async function main() {
  await syncCatalog(db);
  await closeDb();
  console.log('Permisos y plantillas al día.');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
