import { eq, inArray } from 'drizzle-orm';
import type { Db, Tx } from '@/db';
import { classSession, teamMember } from '@/db/schema';
import { logAudit } from '@/lib/audit';
import { cancelClass, closeDay, type ParteDelDia } from '@/lib/booking/class-cancel';
import { changeClassCoach, moveClass } from '@/lib/booking/class-move';
import { coachShortName } from '@/lib/booking/coach-name';
import type { ClassRow } from '@/lib/booking/core';
import { reabrir } from '@/lib/booking/reabrir';
import { getBookingRules, type BookingRules } from '@/lib/booking/rules';
import { dayMonth, laHora } from '@/lib/booking/time';
import { UserFacingError } from '@/lib/errors';
import { isUuid } from '@/lib/validation';
import { NO_ENCONTRADA, SIN_PERMISO, acceso, puedeAbrir, type Equipo } from './acceso';
import { claseEnTexto } from './lista';

const equipo = (e: Equipo) => ({ kind: 'equipo', id: e.id }) as const;

/** «el día 25 nov», «la mañana del 25 nov», «la tarde del 25 nov»: la bitácora de cerrar y de volver a abrir. */
const parteEnTexto = (parte: ParteDelDia, date: string) => (parte === 'dia' ? `el día ${dayMonth(date)}` : `la ${parte === 'manana' ? 'mañana' : 'tarde'} del ${dayMonth(date)}`);
const nClases = (n: number) => `${n} ${n === 1 ? 'clase' : 'clases'}`;

/**
 * La clase, si esta persona la ve y tiene el permiso de esa acción (cada acción, su permiso: decisión 9). El permiso se
 * revisa aparte de `acceso().cancelar`/`mover`/`cambiarCoach` a propósito: así lo de «ya empezó» o «ya terminó» lo dice
 * el núcleo con su texto. Esta lectura no lleva candado: lo que va a la bitácora sale de la clase ya bloqueada
 * (`alGuardar`), y ahí se vuelve a ver que la siga viendo.
 */
async function paraCambiar(db: Db, e: Equipo, classId: string, now: Date, permiso: 'clases.cancelar' | 'clases.mover' | 'clases.coach') {
  const [c] = isUuid(classId) ? await db.select().from(classSession).where(eq(classSession.id, classId)) : [];
  const rules = await getBookingRules(db);
  const a = c ? acceso(e, c, now, rules) : null;
  if (!c || !a?.ver) throw new UserFacingError(NO_ENCONTRADA);
  if (!e.permissions.has(permiso)) throw new UserFacingError(SIN_PERMISO);
  return rules;
}

/**
 * Lo que va a la bitácora, en la transacción del servicio y con la clase bloqueada: si no se puede escribir, no se guarda
 * nada (todo o nada, como `accounts/*`). Antes se vuelve a ver que la siga viendo (pudo cambiar la coach entre la lectura
 * y el candado): si ya no, no se hace nada.
 */
const anotar =
  (e: Equipo, now: Date, rules: BookingRules, entrada: (tx: Tx, cls: ClassRow) => Promise<{ action: string; summary: string }>) =>
  async (tx: Tx, cls: ClassRow) => {
    if (!acceso(e, cls, now, rules).ver) throw new UserFacingError(NO_ENCONTRADA);
    const { action, summary } = await entrada(tx, cls);
    await logAudit(tx, { actorId: e.id, action, entity: 'clase', entityId: cls.id, summary });
  };

/**
 * Cancelar una clase desde el panel (regla 10), con «Cancelar una clase o cerrar un día» y su renglón en la bitácora.
 * `soloSinEmpezar`: lo pide el Inicio (F9), no Clases (`cancelClass`).
 */
export async function cancelarClase(db: Db, e: Equipo, input: { classId: string; reason?: string; soloSinEmpezar?: boolean }, now: Date) {
  const rules = await paraCambiar(db, e, input.classId, now, 'clases.cancelar');
  return cancelClass(db, equipo(e), input, now, anotar(e, now, rules, async (_tx, cls) => ({ action: 'clase.cancelar', summary: `Canceló ${claseEnTexto(cls)}` })));
}

/** Mover una clase a otra hora del mismo día (decisión 4), con «Mover una clase» y su renglón en la bitácora («de X a Y»). */
export async function moverClase(db: Db, e: Equipo, input: { classId: string; time: string }, now: Date) {
  const rules = await paraCambiar(db, e, input.classId, now, 'clases.mover');
  return moveClass(
    db,
    equipo(e),
    input,
    now,
    anotar(e, now, rules, async (_tx, cls) => ({ action: 'clase.mover', summary: `Movió ${claseEnTexto(cls)} a ${laHora(input.time)}` })),
  );
}

/** Cambiar la coach de una sola clase (decisión 9), con «Cambiar la coach de un día» y su renglón en la bitácora («de X a Y»). */
export async function cambiarCoach(db: Db, e: Equipo, input: { classId: string; coachId: string }, now: Date) {
  const rules = await paraCambiar(db, e, input.classId, now, 'clases.coach');
  return changeClassCoach(
    db,
    equipo(e),
    input,
    now,
    anotar(e, now, rules, async (tx, cls) => {
      // Nombres de las coaches (nunca de alumnas), para que «Lo último» diga quién la daba y quién la da.
      const fichas = await tx.select({ id: teamMember.id, name: teamMember.name }).from(teamMember).where(inArray(teamMember.id, [cls.coachId, input.coachId]));
      const nombre = (id: string) => coachShortName(fichas.find((f) => f.id === id)?.name ?? 'otra coach');
      return { action: 'clase.coach', summary: `Cambió la coach de ${claseEnTexto(cls)} (de ${nombre(cls.coachId)} a ${nombre(input.coachId)})` };
    }),
  );
}

/**
 * «Cerrar este día» (D-30): con el mismo permiso que cancelar una clase y, como toca las clases de todo el estudio,
 * también con «Ver todas las clases» (una coach que solo ve las suyas no cierra el día de las demás). Con `parte`, solo la
 * mañana o la tarde (plan de la 2b, decisión 9). La bitácora dice qué cerró y cuántas, en la misma transacción.
 */
export async function cerrarDia(db: Db, e: Equipo, input: { date: string; classIds?: string[]; todas?: boolean; reason?: string; parte?: ParteDelDia }, now: Date) {
  if (!e.permissions.has('clases.cancelar') || !e.permissions.has('clases.ver_todas')) throw new UserFacingError(SIN_PERMISO);
  return closeDay(db, equipo(e), input, now, (tx, r) =>
    logAudit(tx, {
      actorId: e.id,
      action: 'dia.cerrar',
      entity: 'dia',
      entityId: input.date,
      summary: `Cerró ${parteEnTexto(input.parte ?? 'dia', input.date)} (${nClases(r.classes.length)})`,
    }),
  );
}

/**
 * «Volver a abrir» el día, la mañana o la tarde (spec del panel, lectura 5; plan de la 2b, decisión 8), con «Abrir una
 * clase o un día antes». Solo lo cerrado con «Cerrar este día» que aún no empieza; quedan vacías, sin avisos a las alumnas
 * (a la coach de cada una, sí: `reabrir`). La bitácora dice cuántas se abrieron y cuántas no (a esa hora ya hay otra
 * clase, o su coach ya no da clases), en la misma transacción; si no se abrió ninguna, no hay nada que anotar. Como «Cerrar
 * este día», pide también «Ver todas las clases» (menor 7 de la revisión de la rama de la 2b).
 */
export async function reabrirDia(db: Db, e: Equipo, input: { date: string; parte: ParteDelDia }, now: Date) {
  const actor = puedeAbrir(e);
  return reabrir(db, actor, input, now, async (tx, r) => {
    if (r.reabiertas === 0) return;
    const no = r.ocupadas === 0 ? '' : ` · ${r.ocupadas} no ${r.ocupadas === 1 ? 'se abrió' : 'se abrieron'}: a esa hora ya hay otra clase`;
    const sinCoach = r.sinCoach === 0 ? '' : ` · ${r.sinCoach} no ${r.sinCoach === 1 ? 'se abrió' : 'se abrieron'}: su coach ya no da clases`;
    await logAudit(tx, {
      actorId: e.id,
      action: 'dia.reabrir',
      entity: 'dia',
      entityId: input.date,
      summary: `Volvió a abrir ${parteEnTexto(input.parte, input.date)} (${nClases(r.reabiertas)})${no}${sinCoach}`,
    });
  });
}
