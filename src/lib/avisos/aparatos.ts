import { and, desc, eq, gt, inArray, ne } from 'drizzle-orm';
import { z } from 'zod';
import type { DbOrTx } from '@/db';
import { pushSubscription, studentSession } from '@/db/schema';
import { UserFacingError } from '@/lib/errors';

/** Hasta cuántos aparatos guarda una alumna (lectura 7). */
export const MAX_DEVICES = 10;

/**
 * Solo los servicios de push de los navegadores (lectura 6): Google (Chrome, Edge en Android), Apple (Safari),
 * Mozilla (Firefox) y Microsoft (Edge en Windows). Cualquier otra dirección se rechaza: el servidor le mandaría
 * peticiones a donde diga quien la guardó.
 */
const PUSH_HOSTS = /^(fcm\.googleapis\.com|android\.googleapis\.com|web\.push\.apple\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.notify\.windows\.com)$/;

export function isPushEndpoint(value: string): boolean {
  try {
    const u = new URL(value);
    // Se exige la forma ya normalizada (la que da el navegador en PushSubscription.endpoint): web-push 3.6.7 lee
    // la dirección con el viejo url.parse, que entiende otro host en «https://fcm%2egoogleapis%2ecom/x»,
    // «https:fcm.googleapis.com/x» y parecidas. Si new URL() la reescribe, se rechaza.
    return u.href === value && u.protocol === 'https:' && !u.port && !u.username && !u.password && PUSH_HOSTS.test(u.hostname);
  } catch {
    return false;
  }
}

const B64URL = /^[A-Za-z0-9_-]+={0,2}$/;
const bytes = (value: string) => Buffer.from(value, 'base64url');
/**
 * Lo que da PushSubscription.toJSON() en el navegador. p256dh es una llave P-256 sin comprimir (65 bytes que
 * empiezan con 0x04) y auth son 16 bytes, en base64url.
 */
const subscriptionSchema = z.object({
  endpoint: z.string().max(2048).refine(isPushEndpoint),
  keys: z.object({
    p256dh: z
      .string()
      .min(86)
      .max(88)
      .regex(B64URL)
      .refine((v) => {
        const b = bytes(v);
        return b.length === 65 && b[0] === 0x04;
      }),
    auth: z
      .string()
      .min(22)
      .max(24)
      .regex(B64URL)
      .refine((v) => bytes(v).length === 16),
  }),
});

const BAD_DEVICE = 'No pudimos activar los avisos en este aparato.';

/** Cómo se llama el aparato, sin guardar el navegador entero. */
export function deviceLabel(userAgent: string): string {
  if (/iPhone|iPod/.test(userAgent)) return 'iPhone';
  if (/iPad/.test(userAgent)) return 'iPad';
  if (/Android/.test(userAgent)) return 'Android';
  return 'Computadora';
}

/**
 * Guarda (o pone al día) este aparato para los avisos de la app, ligado a la sesión con que se guarda (lectura 5).
 * Si la dirección ya estaba (otra alumna entró en ese teléfono), pasa a esta. Deja a lo más MAX_DEVICES por alumna.
 */
export async function savePushDevice(
  db: DbOrTx,
  input: { studentId: string; sessionId: string; raw: unknown; userAgent: string; now: Date },
): Promise<void> {
  const parsed = subscriptionSchema.safeParse(input.raw);
  if (!parsed.success) throw new UserFacingError(BAD_DEVICE);
  const { endpoint, keys } = parsed.data;
  const values = { studentId: input.studentId, sessionId: input.sessionId, p256dh: keys.p256dh, auth: keys.auth, device: deviceLabel(input.userAgent), lastSeenAt: input.now };
  await db
    .insert(pushSubscription)
    .values({ endpoint, ...values, createdAt: input.now })
    .onConflictDoUpdate({ target: pushSubscription.endpoint, set: values });
  // El recién guardado se queda siempre: el recorte elige entre los demás, en un orden fijo.
  const extra = await db
    .select({ id: pushSubscription.id })
    .from(pushSubscription)
    .where(and(eq(pushSubscription.studentId, input.studentId), ne(pushSubscription.endpoint, endpoint)))
    .orderBy(desc(pushSubscription.lastSeenAt), desc(pushSubscription.createdAt), desc(pushSubscription.id))
    .offset(MAX_DEVICES - 1);
  if (extra.length) await db.delete(pushSubscription).where(inArray(pushSubscription.id, extra.map((e) => e.id)));
}

/** Quita este aparato (ya no hay permiso, o ella apagó los avisos en él). Solo el suyo. */
export async function removePushDevice(db: DbOrTx, studentId: string, endpoint: string): Promise<void> {
  await db.delete(pushSubscription).where(and(eq(pushSubscription.studentId, studentId), eq(pushSubscription.endpoint, endpoint)));
}

export type PushDevice = { id: string; endpoint: string; p256dh: string; auth: string };

/** Los aparatos de la alumna con una sesión vigente: a esos se les manda. */
export async function devicesFor(db: DbOrTx, studentId: string, now: Date): Promise<PushDevice[]> {
  return db
    .select({ id: pushSubscription.id, endpoint: pushSubscription.endpoint, p256dh: pushSubscription.p256dh, auth: pushSubscription.auth })
    .from(pushSubscription)
    .innerJoin(studentSession, and(eq(studentSession.id, pushSubscription.sessionId), eq(studentSession.userId, pushSubscription.studentId)))
    .where(and(eq(pushSubscription.studentId, studentId), gt(studentSession.expiresAt, now)));
}

/**
 * El servicio de push dijo que ese aparato ya no existe (404 o 410): se da de baja (spec, sección 2).
 * No filtra por alumna a propósito: solo lo usa el que manda (tarea 9), con direcciones ya guardadas, y ninguna
 * acción lo expone.
 */
export async function forgetEndpoint(db: DbOrTx, endpoint: string): Promise<void> {
  await db.delete(pushSubscription).where(eq(pushSubscription.endpoint, endpoint));
}

export async function markSent(db: DbOrTx, id: string, now: Date): Promise<void> {
  await db.update(pushSubscription).set({ lastSentAt: now }).where(eq(pushSubscription.id, id));
}
