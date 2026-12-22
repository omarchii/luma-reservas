/**
 * Los pasos del despliegue. La entrada es `scripts/release.ts` (`pnpm release`, Railway antes de cada despliegue),
 * que carga el entorno y siempre los corre; las pruebas importan este archivo sin correrlo.
 */
import { closeDb, databaseUrl, db } from '../src/db';
import { runMigrations } from '../src/db/migrate';
import { seedContent } from '../src/lib/content/seed';
import { checkEnv } from '../src/lib/env-check';
import { LOTE_AJUSTES, LOTE_ALUMNAS, LOTE_CAJA, LOTE_CAJA_3C, LOTE_RESERVAS, repartirNotaTodas, repartirPermisosNuevos } from '../src/lib/permissions/reparto';
import { syncCatalog } from '../src/lib/permissions/service';
import { comprobarPuestosDeSiempre, pistaSiQuedanSinPuesto } from '../src/lib/puestos/sin-puesto';

/** Una variable con la que la versión nueva no arrancaría: se dice sin la pila, como al arrancar. */
export class VariableMal extends Error {}

/** Lo que corre Railway antes de cada despliegue: revisar las variables, migrar y luego sembrar. Si algo falla, el despliegue no sigue. */
export async function release(env: Record<string, string | undefined> = process.env) {
  // Primero las variables, con la misma revisión que el arranque (src/instrumentation.ts): si la versión nueva no
  // podría arrancar, la base no se toca y sigue la de antes. `next start` toma NODE_ENV=production si no viene, así que
  // aquí se revisa igual, por si Railway no la pone en este paso.
  try {
    checkEnv({ ...env, NODE_ENV: env.NODE_ENV || 'production' });
  } catch (err) {
    throw new VariableMal(`${err instanceof Error ? err.message : String(err)}. La base no se tocó.`);
  }
  await runMigrations(db, databaseUrl(env)).catch((err: unknown) => {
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
  console.log('[release] permisos de Caja repartidos:', await repartirPermisosNuevos(db, LOTE_CAJA));
  console.log('[release] permisos nuevos de Caja (3c) repartidos:', await repartirPermisosNuevos(db, LOTE_CAJA_3C));
  // Después de syncCatalog (ya sumó `clases.nota_todas` a las plantillas de Gerencia y Recepción) y de los lotes.
  console.log('[release] la nota en todas las clases, repartida:', await repartirNotaTodas(db));
  await seedContent(db);
  console.log('[release] permisos, plantillas y datos al día');
  await closeDb();
}
