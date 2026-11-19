import { sql } from 'drizzle-orm';
import type { Db } from '@/db';
import { systemState } from '@/db/schema';
import { sendEmail } from '@/lib/email';
import { emailAssetsBase } from '@/lib/email/assets';
import { loadEmailFooter } from '@/lib/email/footer';
import { tokenEmail } from '@/lib/email/templates';
import type { PhotoStorage } from '@/lib/photos/storage';
import type { Publisher } from '@/lib/publish/providers';
import { readState, writeState } from '@/lib/system-state';
import { cleanupNotifications, cleanupPhotos } from './cleanup';
import { tokenNotice } from './token-notice';

const DAY = 24 * 60 * 60_000;

export type MaintenanceDeps = { db: Db; storage: PhotoStorage; publisher: Publisher; developerEmail?: string; repo?: string; now?: Date };

/** Corre la limpieza si pasaron 24 horas desde la última. Devuelve false si no tocaba. */
export async function runMaintenanceIfDue(d: MaintenanceDeps): Promise<boolean> {
  const now = d.now ?? new Date();
  // Se marca antes de correr: si el servidor se reinicia a media limpieza, no se repite enseguida.
  if (!(await claimMaintenance(d.db, now))) return false;
  const photos = await cleanupPhotos(d.db, d.storage, now);
  const notices = await cleanupNotifications(d.db, now);
  console.log(`[limpieza] fotos borradas: ${photos}; avisos borrados: ${notices}`);
  await checkToken(d, now);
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

async function checkToken(d: MaintenanceDeps, now: Date) {
  try {
    const fresh = await d.publisher.tokenExpiration();
    if (fresh) await writeState(d.db, 'github.token_vence', fresh.toISOString());
  } catch (err) {
    console.error('[limpieza] no se pudo revisar el token de GitHub', err);
  }
  const exp = await readState<string>(d.db, 'github.token_vence');
  const last = await readState<string>(d.db, 'github.token_aviso');
  const notice = tokenNotice(exp ? new Date(exp) : null, last ? new Date(last) : null, now);
  if (!notice || !d.developerEmail) return;
  await sendEmail({ to: d.developerEmail, ...tokenEmail({ daysLeft: notice.daysLeft, repo: d.repo ?? '', footer: await loadEmailFooter(d.db), assetsBase: emailAssetsBase() }) });
  await writeState(d.db, 'github.token_aviso', now.toISOString());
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
