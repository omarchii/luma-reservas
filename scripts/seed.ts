import './_env';
import { closeDb, db } from '../src/db';
import { seedContent } from '../src/lib/content/seed';
import { LOTE_AJUSTES, LOTE_ALUMNAS, LOTE_CAJA, LOTE_CAJA_3C, LOTE_RESERVAS, repartirNotaTodas, repartirPermisosNuevos } from '../src/lib/permissions/reparto';
import { syncCatalog } from '../src/lib/permissions/service';

async function main() {
  await syncCatalog(db);
  console.log('Permisos repartidos:', await repartirPermisosNuevos(db, LOTE_RESERVAS));
  console.log('Permisos de Alumnas repartidos:', await repartirPermisosNuevos(db, LOTE_ALUMNAS));
  console.log('Permisos de Ajustes repartidos:', await repartirPermisosNuevos(db, LOTE_AJUSTES));
  console.log('Permisos de Caja repartidos:', await repartirPermisosNuevos(db, LOTE_CAJA));
  console.log('Permisos nuevos de Caja (3c) repartidos:', await repartirPermisosNuevos(db, LOTE_CAJA_3C));
  console.log('La nota en todas las clases, repartida:', await repartirNotaTodas(db));
  await seedContent(db);
  await closeDb();
  console.log('Permisos, plantillas y datos del estudio al día.');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
