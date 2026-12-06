import { eq, inArray } from 'drizzle-orm';
import type { Db } from '@/db';
import { classSession, teamMember } from '@/db/schema';
import { logAudit } from '@/lib/audit';
import { cancelClass, closeDay } from '@/lib/booking/class-cancel';
import { changeClassCoach, moveClass } from '@/lib/booking/class-move';
import { coachShortName } from '@/lib/booking/coach-name';
import { getBookingRules } from '@/lib/booking/rules';
import { dayMonth, laHora } from '@/lib/booking/time';
import { UserFacingError } from '@/lib/errors';
import { isUuid } from '@/lib/validation';
import { NO_ENCONTRADA, SIN_PERMISO, acceso, type Equipo } from './acceso';
import { claseEnTexto } from './lista';

const equipo = (e: Equipo) => ({ kind: 'equipo', id: e.id }) as const;

/**
 * La clase, si esta persona la ve y tiene el permiso de esa acción (cada acción, su permiso: decisión 9). El permiso se
 * revisa aparte de `acceso().cancelar`/`mover`/`cambiarCoach` a propósito: así lo de «ya empezó» o «ya terminó» lo dice
 * el núcleo con su texto.
 */
async function paraCambiar(db: Db, e: Equipo, classId: string, now: Date, permiso: 'clases.cancelar' | 'clases.mover' | 'clases.coach') {
  const [c] = isUuid(classId) ? await db.select().from(classSession).where(eq(classSession.id, classId)) : [];
  const a = c ? acceso(e, c, now, await getBookingRules(db)) : null;
  if (!c || !a?.ver) throw new UserFacingError(NO_ENCONTRADA);
  if (!e.permissions.has(permiso)) throw new UserFacingError(SIN_PERMISO);
  return c;
}

/** Cancelar una clase desde el panel (regla 10), con «Cancelar una clase o cerrar un día» y su renglón en la bitácora. */
export async function cancelarClase(db: Db, e: Equipo, input: { classId: string; reason?: string }, now: Date) {
  const c = await paraCambiar(db, e, input.classId, now, 'clases.cancelar');
  const r = await cancelClass(db, equipo(e), input, now);
  await logAudit(db, { actorId: e.id, action: 'clase.cancelar', entity: 'clase', entityId: c.id, summary: `Canceló ${claseEnTexto(c)}` });
  return r;
}

/** Mover una clase a otra hora del mismo día (decisión 4), con «Mover una clase» y su renglón en la bitácora. */
export async function moverClase(db: Db, e: Equipo, input: { classId: string; time: string }, now: Date) {
  const c = await paraCambiar(db, e, input.classId, now, 'clases.mover');
  const r = await moveClass(db, equipo(e), input, now);
  await logAudit(db, { actorId: e.id, action: 'clase.mover', entity: 'clase', entityId: c.id, summary: `Movió ${claseEnTexto(c)} a ${laHora(input.time)}` });
  return r;
}

/** Cambiar la coach de una sola clase (decisión 9), con «Cambiar la coach de un día» y su renglón en la bitácora. */
export async function cambiarCoach(db: Db, e: Equipo, input: { classId: string; coachId: string }, now: Date) {
  const c = await paraCambiar(db, e, input.classId, now, 'clases.coach');
  const r = await changeClassCoach(db, equipo(e), input, now);
  // Nombres de las coaches (nunca de alumnas), para que «Lo último» diga quién la daba y quién la da.
  const fichas = await db.select({ id: teamMember.id, name: teamMember.name }).from(teamMember).where(inArray(teamMember.id, [c.coachId, input.coachId]));
  const nombre = (id: string) => coachShortName(fichas.find((f) => f.id === id)?.name ?? 'otra coach');
  await logAudit(db, {
    actorId: e.id,
    action: 'clase.coach',
    entity: 'clase',
    entityId: c.id,
    summary: `Cambió la coach de ${claseEnTexto(c)} (de ${nombre(c.coachId)} a ${nombre(input.coachId)})`,
  });
  return r;
}

/**
 * «Cerrar este día» (D-30): con el mismo permiso que cancelar una clase y, como toca las clases de todo el estudio,
 * también con «Ver todas las clases» (una coach que solo ve las suyas no cierra el día de las demás). La bitácora dice
 * cuántas cerró.
 */
export async function cerrarDia(db: Db, e: Equipo, input: { date: string; classIds?: string[]; reason?: string }, now: Date) {
  if (!e.permissions.has('clases.cancelar') || !e.permissions.has('clases.ver_todas')) throw new UserFacingError(SIN_PERMISO);
  const r = await closeDay(db, equipo(e), input, now);
  await logAudit(db, {
    actorId: e.id,
    action: 'dia.cerrar',
    entity: 'dia',
    entityId: input.date,
    summary: `Cerró el día ${dayMonth(input.date)} (${r.classes.length} ${r.classes.length === 1 ? 'clase' : 'clases'})`,
  });
  return r;
}
