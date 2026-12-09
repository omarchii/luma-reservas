import './_env';
import { closeDb, databaseUrl, db } from '../src/db';
import { runMigrations } from '../src/db/migrate';
import { seedContent } from '../src/lib/content/seed';
import { LOTE_AJUSTES, LOTE_ALUMNAS, LOTE_RESERVAS, repartirPermisosNuevos } from '../src/lib/permissions/reparto';
import { syncCatalog } from '../src/lib/permissions/service';

/** Lo que corre Railway antes de cada despliegue: migrar y luego sembrar. Si algo falla, el despliegue no sigue. */
async function main() {
  await runMigrations(db, databaseUrl());
  console.log('[release] base de datos al día');
  await syncCatalog(db);
  console.log('[release] permisos repartidos:', await repartirPermisosNuevos(db, LOTE_RESERVAS));
  console.log('[release] permisos de Alumnas repartidos:', await repartirPermisosNuevos(db, LOTE_ALUMNAS));
  console.log('[release] permisos de Ajustes repartidos:', await repartirPermisosNuevos(db, LOTE_AJUSTES));
  await seedContent(db);
  console.log('[release] permisos, plantillas y datos al día');
  await closeDb();
}

main().catch((error) => {
  console.error('[release] falló', error);
  process.exit(1);
});
