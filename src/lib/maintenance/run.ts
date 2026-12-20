import { sql } from 'drizzle-orm';
import type { Db } from '@/db';
import { systemState } from '@/db/schema';
import type { PhotoStorage } from '@/lib/photos/storage';
import type { Publisher } from '@/lib/publish/providers';
import { writeState } from '@/lib/system-state';
import { cleanupNotifications, cleanupPhotos } from './cleanup';

const DAY = 24 * 60 * 60_000;

export type MaintenanceDeps = { db: Db; storage: PhotoStorage; publisher: Publisher; now?: Date };

/** Corre la limpieza si pasaron 24 horas desde la última. Devuelve false si no tocaba. */
export async function runMaintenanceIfDue(d: MaintenanceDeps): Promise<boolean> {
  const now = d.now ?? new Date();
  // Se marca antes de correr: si el servidor se reinicia a media limpieza, no se repite enseguida.
  if (!(await claimMaintenance(d.db, now))) return false;
  const photos = await cleanupPhotos(d.db, d.storage, now);
  const notices = await cleanupNotifications(d.db, now);
  console.log(`[limpieza] fotos borradas: ${photos}; avisos borrados: ${notices}`);
  await checkToken(d);
  return true;
}

/**
 * Marca la limpieza de hoy solo si la última fue hace 24 horas o más, en una sola sentencia: si dos
 * procesos lo intentan a la vez, Postgres bloquea la fila y solo a uno le devuelve la fila escrita.
 */
export async function claimMaintenance(db: Db, now: Date): Promise<boolean> {
  const value = now.toISOString();
  const dayBefore = new Date(now.getTime() - DAY).toISOString();
  const rows = await db
    .insert(systemState)
    .values({ key: 'limpieza.ultima', value })
    .onConflictDoUpdate({
      target: systemState.key,
      set: { value, updatedAt: sql`now()` },
      setWhere: sql`(${systemState.value} #>> '{}')::timestamptz <= ${dayBefore}::timestamptz`,
    })
    .returning({ key: systemState.key });
  return rows.length > 0;
}

/**
 * Guarda cuándo vence el token con que el botón Publicar arranca la web en GitHub (`github.token_vence`). Desde la
 * primera crítica del panel (F8, correo 22, 2026-12-15) ya no se le escribe a nadie cuando está por vencer.
 */
async function checkToken(d: MaintenanceDeps) {
  try {
    const fresh = await d.publisher.tokenExpiration();
    if (fresh) await writeState(d.db, 'github.token_vence', fresh.toISOString());
  } catch (err) {
    console.error('[limpieza] no se pudo revisar el token de GitHub', err);
  }
}

/** En el servidor: al arrancar y cada hora revisa si toca. Nunca lanza: un fallo solo se anota. */
export function startMaintenanceScheduler(getDeps: () => MaintenanceDeps) {
  const tick = () =>
    Promise.resolve()
      .then(() => runMaintenanceIfDue(getDeps()))
      .catch((err) => console.error('[limpieza] falló', err));
  void tick();
  const t = setInterval(tick, 60 * 60_000);
  t.unref?.();
}
