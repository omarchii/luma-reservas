import { and, eq, isNull } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { teamMember } from '@/db/schema';
import type { BookingRules } from '@/lib/booking/rules';
import { studioDate } from '@/lib/booking/time';
import { UserFacingError } from '@/lib/errors';
import type { PermissionKey } from '@/lib/permissions/catalog';

/** Quien mira o actúa desde el panel: sus permisos (por persona) y la ficha de coach ligada a su cuenta, si tiene. */
export type Equipo = { id: string; name: string; permissions: ReadonlySet<PermissionKey>; coachId: string | null };

/** La ficha de coach ligada a la cuenta (Equipo → «Ligar cuenta»), si no se quitó del equipo. */
export async function coachIdDe(db: DbOrTx, userId: string): Promise<string | null> {
  const [row] = await db.select({ id: teamMember.id }).from(teamMember).where(and(eq(teamMember.userId, userId), isNull(teamMember.removedAt)));
  return row?.id ?? null;
}

export async function comoEquipo(db: DbOrTx, m: { id: string; name: string; permissions: ReadonlySet<PermissionKey> }): Promise<Equipo> {
  return { id: m.id, name: m.name, permissions: m.permissions, coachId: await coachIdDe(db, m.id) };
}

export type ClaseParaAcceso = { coachId: string; localDate: string; startsAt: Date; durationMinutes: number; status: string; closedAt: Date | null };

export type Acceso = {
  ver: boolean;
  /** Es la coach de esa clase. */
  esSuya: boolean;
  pasarLista: boolean;
  corregirLista: boolean;
  salud: boolean;
  nota: boolean;
  cancelar: boolean;
  mover: boolean;
  cambiarCoach: boolean;
  reservar: boolean;
  /** «A quién no le llegó el aviso» (decisión 10): quien cambia clases o reserva por alumnas. */
  entrega: boolean;
};

export const MIN = 60_000;
const NADA: Acceso = {
  ver: false, esSuya: false, pasarLista: false, corregirLista: false, salud: false, nota: false,
  cancelar: false, mover: false, cambiarCoach: false, reservar: false, entrega: false,
};

export const termino = (c: Pick<ClaseParaAcceso, 'startsAt' | 'durationMinutes' | 'closedAt'>, now: Date) =>
  c.closedAt !== null || now.getTime() >= c.startsAt.getTime() + c.durationMinutes * MIN;

/**
 * La única regla de quién puede qué en una clase (memoria luma-permisos; D-30; decisiones del 2026-12-06). La coach ve
 * y pasa lista solo en las suyas, desde `listaAbreMinutos` antes y hasta que acaba ese día; corregir una lista es solo
 * con la clase terminada. Lo de salud: «en todas» o, en las suyas, «en sus clases»; nunca por ver todas las clases.
 */
export function acceso(e: Equipo, c: ClaseParaAcceso, now: Date, rules: Pick<BookingRules, 'listaAbreMinutos'>): Acceso {
  const has = (k: PermissionKey) => e.permissions.has(k);
  const esSuya = e.coachId !== null && e.coachId === c.coachId;
  const ver = has('clases.ver_todas') || (esSuya && has('clases.ver_propias'));
  if (!ver) return NADA;
  const enPie = c.status === 'programada';
  const acabo = termino(c, now);
  const abre = c.startsAt.getTime() - rules.listaAbreMinutos * MIN;
  return {
    ver,
    esSuya,
    // Abre `listaAbreMinutos` antes (el límite de abajo) y cierra al acabar el día de la clase. Con `<=` y no `===`,
    // una clase a las 00:15 abre a las 23:45 del día anterior (fechas 'YYYY-MM-DD': se comparan como texto).
    pasarLista: enPie && esSuya && has('lista.pasar') && now.getTime() >= abre && studioDate(now) <= c.localDate,
    corregirLista: enPie && acabo && has('lista.corregir'),
    salud: has('salud.ver_todas') || (esSuya && has('salud.ver_propias')),
    // Decisión 8: la nota la escriben Gerencia, Recepción y la coach de esa clase. Si Gerencia le da a una coach «Ver
    // todas las clases», también podrá escribir la nota en las demás: los permisos son por persona y se acepta así.
    nota: enPie && has('clases.nota'),
    cancelar: enPie && !acabo && has('clases.cancelar'),
    mover: enPie && !acabo && has('clases.mover'),
    cambiarCoach: enPie && !acabo && has('clases.coach'),
    reservar: enPie && !acabo && has('reservas.alumnas'),
    entrega: has('clases.cancelar') || has('clases.mover') || has('clases.coach') || has('reservas.alumnas'),
  };
}

export const NO_ENCONTRADA = 'No encontramos esa clase.';
export const SIN_PERMISO = 'No tienes permiso para hacer esto. Pídele acceso a gerencia.';

/** Exige el permiso y devuelve a quien actúa como lo anotan los servicios de reservas (`actorKind: 'equipo'`). */
export function puede(e: Equipo, permiso: PermissionKey) {
  if (!e.permissions.has(permiso)) throw new UserFacingError(SIN_PERMISO);
  return { kind: 'equipo', id: e.id } as const;
}
