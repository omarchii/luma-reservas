import { createHmac, timingSafeEqual } from 'node:crypto';
import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { user } from '@/db/schema';
import { UserFacingError } from '@/lib/errors';
import { loadMember, type Member } from '@/lib/member';

export const VIEW_AS_COOKIE = 'luma_ver_como';
export const VIEW_AS_BLOCKED = 'Estás usando "Ver como". Vuelve a tu cuenta para hacer cambios.';
export const VIEW_AS_ENDED = '"Ver como" terminó. Toca «Salir de esta vista» para seguir.';
/** Cuánto dura "Ver como" si nadie lo cierra (va firmado en la cookie). */
export const VIEW_AS_SECONDS = 60 * 60 * 2;
/**
 * La cookie dura un día más que la firma: así, al vencer, el servidor todavía la ve y sabe que
 * "Ver como" terminó (no deja guardar y muestra la barra para salir), en vez de olvidarla en silencio.
 */
export const VIEW_AS_COOKIE_SECONDS = VIEW_AS_SECONDS + 60 * 60 * 24;

/**
 * La cuenta que entró (real) y, si usa "Ver como", la persona que está viendo.
 * viewAsEnded: hay un "Ver como" de esta sesión que ya no vale (venció, la persona vista se desactivó
 * o a la dueña le quitaron el permiso). Mientras no vuelva a su cuenta, no se guarda nada.
 */
export type PanelSession = { real: Member; viewed: Member | null; viewAsEnded?: boolean };

/** La persona que se está viendo, o null si no aplica (sin permiso, ella misma, cuenta desactivada). */
export async function resolveViewAs(db: Db, real: Member, targetId: string | undefined): Promise<Member | null> {
  if (!targetId || targetId === real.id) return null;
  // Se revisa en cada petición: si a la dueña le quitan el permiso, "Ver como" deja de valer.
  if (!real.permissions.has('cuentas.gestionar')) return null;
  // A la cuenta de Soporte no se le ve el panel. loadMember no se toca: también arma su propia sesión.
  const [t] = await db.select({ support: user.support }).from(user).where(eq(user.id, targetId));
  if (t?.support) return null;
  return loadMember(db, targetId);
}

/** Llave propia para la firma, sacada del secreto de Better Auth (no se usa el secreto tal cual). */
function viewAsKey(secret: string) {
  return createHmac('sha256', secret).update('luma-ver-como-key').digest();
}

function sign(secret: string, sessionId: string, targetId: string, exp: number) {
  return createHmac('sha256', viewAsKey(secret)).update(`${sessionId}:${targetId}:${exp}`).digest('base64url');
}

/**
 * Valor firmado de la cookie: a quién se ve y hasta cuándo, atado a la sesión de quien lo pidió.
 * Al salir o cambiar de sesión deja de valer, y sin el secreto no se puede inventar.
 */
export function signViewAs(secret: string, sessionId: string, targetId: string, now = Date.now()) {
  const exp = Math.floor(now / 1000) + VIEW_AS_SECONDS;
  return `${targetId}.${exp}.${sign(secret, sessionId, targetId, exp)}`;
}

/**
 * Lee la cookie. 'none': no hay, o no es de esta sesión (o está alterada): se ignora.
 * 'valid': firmada para esta sesión y vigente. 'expired': firmada para esta sesión, pero ya venció.
 */
export type ViewAsCookie = { status: 'none' } | { status: 'valid' | 'expired'; targetId: string };

export function readViewAs(secret: string, sessionId: string, value: string | undefined, now = Date.now()): ViewAsCookie {
  const none = { status: 'none' } as const;
  if (!value) return none;
  const sigAt = value.lastIndexOf('.');
  const expAt = value.lastIndexOf('.', sigAt - 1);
  if (expAt <= 0 || sigAt <= expAt) return none;
  const targetId = value.slice(0, expAt);
  const expText = value.slice(expAt + 1, sigAt);
  if (!/^\d{1,12}$/.test(expText)) return none;
  const exp = Number(expText);
  const given = Buffer.from(value.slice(sigAt + 1));
  const expected = Buffer.from(sign(secret, sessionId, targetId, exp));
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return none;
  return { status: exp * 1000 <= now ? 'expired' : 'valid', targetId };
}

/** Arma el estado de "Ver como" de la sesión a partir de la cookie (ya leída con readViewAs). */
export async function resolvePanelViewAs(db: Db, real: Member, cookie: ViewAsCookie): Promise<{ viewed: Member | null; viewAsEnded: boolean }> {
  if (cookie.status === 'none') return { viewed: null, viewAsEnded: false };
  const viewed = cookie.status === 'valid' ? await resolveViewAs(db, real, cookie.targetId) : null;
  // Una cookie buena de esta sesión que ya no lleva a nadie: "Ver como" terminó sin que ella lo cerrara.
  return viewed ? { viewed, viewAsEnded: false } : { viewed: null, viewAsEnded: true };
}

/**
 * Quien puede guardar: la cuenta real, nunca en "Ver como" ni cuando "Ver como" terminó solo
 * (la pantalla puede seguir mostrando a la otra persona). Lanza el aviso para la pantalla.
 */
export function assertWritable(session: PanelSession): Member {
  if (session.viewed) throw new UserFacingError(VIEW_AS_BLOCKED);
  if (session.viewAsEnded) throw new UserFacingError(VIEW_AS_ENDED);
  return session.real;
}
