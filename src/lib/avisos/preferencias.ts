import { eq } from 'drizzle-orm';
import { z } from 'zod';
import type { DbOrTx } from '@/db';
import { studentNotificationPref } from '@/db/schema';
import { UserFacingError } from '@/lib/errors';
import { DEFAULT_PREFS, type NoticePrefs } from './canales';

/** Los interruptores de la alumna. Sin fila, todo encendido. */
export async function getPrefs(db: DbOrTx, studentId: string): Promise<NoticePrefs> {
  const [row] = await db.select().from(studentNotificationPref).where(eq(studentNotificationPref.studentId, studentId));
  if (!row) return { ...DEFAULT_PREFS };
  return { email: row.email, app: row.app, recordatorio: row.recordatorio, lugar: row.lugar, paquete: row.paquete };
}

// strict: un interruptor que no existe (WhatsApp llega en el 4) se rechaza en vez de ignorarse.
const prefsPatch = z.object({ email: z.boolean(), app: z.boolean(), recordatorio: z.boolean(), lugar: z.boolean(), paquete: z.boolean() }).partial().strict();

/**
 * Cambia uno o varios interruptores; lo que no viene se queda como estaba. En el conflicto solo se escribe lo que
 * cambió: dos interruptores tocados a la vez no se pisan.
 */
export async function savePrefs(db: DbOrTx, studentId: string, raw: unknown, now: Date): Promise<NoticePrefs> {
  const parsed = prefsPatch.safeParse(raw);
  if (!parsed.success) throw new UserFacingError('No pudimos guardar tus avisos. Intenta de nuevo.');
  const patch = parsed.data;
  await db
    .insert(studentNotificationPref)
    .values({ studentId, ...DEFAULT_PREFS, ...patch, updatedAt: now })
    .onConflictDoUpdate({ target: studentNotificationPref.studentId, set: { ...patch, updatedAt: now } });
  return getPrefs(db, studentId);
}
