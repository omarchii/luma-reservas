import './_env';
import { closeDb, databaseUrl, db } from '../src/db';
import { runMigrations } from '../src/db/migrate';
import { seedContent } from '../src/lib/content/seed';
import { LOTE_AJUSTES, LOTE_ALUMNAS, LOTE_RESERVAS, repartirNotaTodas, repartirPermisosNuevos } from '../src/lib/permissions/reparto';
import { syncCatalog } from '../src/lib/permissions/service';
import { avisarQuedaronSinPuesto, comprobarPuestosDeSiempre } from '../src/lib/puestos/sin-puesto';

/** Lo que corre Railway antes de cada despliegue: migrar y luego sembrar. Si algo falla, el despliegue no sigue. */
async function main() {
  await runMigrations(db, databaseUrl());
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
  // Una sola vez, con la migración de los puestos: los nombres de quienes quedaron sin puesto (spec del panel, sección 9).
  // Al final, porque al avisar se borran: un despliegue que falla antes no se los lleva.
  const sinPuesto = await avisarQuedaronSinPuesto(db);
  if (sinPuesto.length) {
    const cuantas = sinPuesto.length === 1 ? 'quedó 1 cuenta sin puesto; se le da uno' : `quedaron ${sinPuesto.length} cuentas sin puesto; se les da uno`;
    console.log(`[release] ${cuantas} en Permisos › Su puesto:`);
    for (const r of sinPuesto) console.log(`[release]   ${r}`);
  }
  await closeDb();
}

main().catch((error) => {
  console.error('[release] falló', error);
  process.exit(1);
});
