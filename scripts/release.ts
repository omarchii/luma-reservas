import './_env';
import { closeDb, databaseUrl, db } from '../src/db';
import { runMigrations } from '../src/db/migrate';
import { seedContent } from '../src/lib/content/seed';
import { LOTE_AJUSTES, LOTE_ALUMNAS, LOTE_RESERVAS, repartirNotaTodas, repartirPermisosNuevos } from '../src/lib/permissions/reparto';
import { syncCatalog } from '../src/lib/permissions/service';
import { comprobarPuestosDeSiempre, pistaSiQuedanSinPuesto } from '../src/lib/puestos/sin-puesto';

/** Lo que corre Railway antes de cada despliegue: migrar y luego sembrar. Si algo falla, el despliegue no sigue. */
async function main() {
  await runMigrations(db, databaseUrl()).catch((err: unknown) => {
    // La 0026 no entra si queda una cuenta sin puesto (salvo Soporte): el despliegue se frena y dice cómo saber cuáles.
    const pista = pistaSiQuedanSinPuesto(err);
    if (pista) console.error(pista);
    throw err;
  });
  // Sin la tabla de los puestos o sin los tres de siempre: sale con 1 y la versión de antes sigue.
  await comprobarPuestosDeSiempre(db);
  console.log('[release] base de datos al día');
  await syncCatalog(db);
  console.log('[release] permisos repartidos:', await repartirPermisosNuevos(db, LOTE_RESERVAS));
  console.log('[release] permisos de Alumnas repartidos:', await repartirPermisosNuevos(db, LOTE_ALUMNAS));
  console.log('[release] permisos de Ajustes repartidos:', await repartirPermisosNuevos(db, LOTE_AJUSTES));
  // Después de syncCatalog (ya sumó `clases.nota_todas` a las plantillas de Gerencia y Recepción) y de los lotes.
  console.log('[release] la nota en todas las clases, repartida:', await repartirNotaTodas(db));
  await seedContent(db);
  console.log('[release] permisos, plantillas y datos al día');
  await closeDb();
}

main().catch((error) => {
  console.error('[release] falló', error);
  process.exit(1);
});
