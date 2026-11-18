import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Db } from '@/db';
import { UserFacingError } from '@/lib/errors';
import { loadMember, type Member } from '@/lib/member';

export const VIEW_AS_COOKIE = 'luma_ver_como';
export const VIEW_AS_BLOCKED = 'Estás usando "Ver como". Vuelve a tu cuenta para hacer cambios.';
/** Cuánto dura "Ver como" si nadie lo cierra. */
export const VIEW_AS_SECONDS = 60 * 60 * 2;

/** La cuenta que entró (real) y, si usa "Ver como", la persona que está viendo. */
export type PanelSession = { real: Member; viewed: Member | null };

/** La persona que se está viendo, o null si no aplica (sin permiso, ella misma, cuenta desactivada). */
export async function resolveViewAs(db: Db, real: Member, targetId: string | undefined): Promise<Member | null> {
  if (!targetId || targetId === real.id) return null;
  // Se revisa en cada petición: si a la dueña le quitan el permiso, "Ver como" se apaga solo.
  if (!real.permissions.has('cuentas.gestionar')) return null;
  return loadMember(db, targetId);
}

function sign(secret: string, sessionId: string, targetId: string, exp: number) {
  return createHmac('sha256', secret).update(`luma-ver-como:${sessionId}:${targetId}:${exp}`).digest('base64url');
}

/**
 * Valor firmado de la cookie: a quién se ve y hasta cuándo, atado a la sesión de quien lo pidió.
 * Al salir o cambiar de sesión deja de valer, y sin el secreto no se puede inventar.
 */
export function signViewAs(secret: string, sessionId: string, targetId: string, now = Date.now()) {
  const exp = Math.floor(now / 1000) + VIEW_AS_SECONDS;
  return `${targetId}.${exp}.${sign(secret, sessionId, targetId, exp)}`;
}

/** El id de la persona vista si la cookie es válida para esta sesión y no ha vencido; si no, undefined. */
export function readViewAs(secret: string, sessionId: string, value: string | undefined, now = Date.now()): string | undefined {
  if (!value) return undefined;
  const sigAt = value.lastIndexOf('.');
  const expAt = value.lastIndexOf('.', sigAt - 1);
  if (expAt <= 0 || sigAt <= expAt) return undefined;
  const targetId = value.slice(0, expAt);
  const expText = value.slice(expAt + 1, sigAt);
  if (!/^\d{1,12}$/.test(expText)) return undefined;
  const exp = Number(expText);
  if (exp * 1000 <= now) return undefined;
  const given = Buffer.from(value.slice(sigAt + 1));
  const expected = Buffer.from(sign(secret, sessionId, targetId, exp));
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return undefined;
  return targetId;
}

/** Quien puede guardar: la cuenta real, nunca en "Ver como". Lanza el aviso para la pantalla si se está viendo como otra. */
export function assertWritable(session: PanelSession): Member {
  if (session.viewed) throw new UserFacingError(VIEW_AS_BLOCKED);
  return session.real;
}
