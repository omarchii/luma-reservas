import { and, asc, count, eq, isNull } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { booking, classSession, scheduleSlot, teamMember } from '@/db/schema';
import { coachViews, type CoachView } from '@/lib/alumna/horario';
import { horasPara } from '@/lib/booking/horario-version';
import { chocaEnElDia } from '@/lib/booking/huecos';
import { getBookingRules } from '@/lib/booking/rules';
import { addDays, studioTime } from '@/lib/booking/time';
import { turnoDe, type Turno } from '@/lib/booking/turno';
import { UserFacingError } from '@/lib/errors';
import type { PhotoStorage } from '@/lib/photos/storage';
import { isUuid } from '@/lib/validation';
import { NO_ENCONTRADA, acceso, puede, termino, type Equipo } from './acceso';
import { coachesSinCuenta } from './avisos-coach';

/*
 * Quién puede dar una clase, para «¿Quién da la clase?» (bloque 1, `moverP`; spec 6.2). Pide `clases.coach` y que la clase
 * se vea. Solo a quienes aceptaría `changeCoachInTx`: instructoras sin baja, sin la que ya la da y sin las que dan otra
 * clase a esa hora. Se lee al abrir la hoja, porque la de la pantalla puede ser vieja: por eso trae también a qué hora quedó
 * y cuántas tienen lugar. Sin nombres de alumnas ni salud.
 */

/** `sinCuenta`: no tiene cuenta activa, así que no le llega «Te toca la clase» (`coachesSinCuenta`): «… avísale tú.». */
export type CoachParaClase = CoachView & { manana: boolean; tarde: boolean; sinCuenta: boolean };
export type CoachesDeLaClase = {
  /** Quien la da ahora. */
  actual: CoachView;
  /** Quien la da la semana que sigue a su hora de siempre (`shortName`), aunque esta semana la dé otra; `null`, una clase extra. */
  deSiempre: string | null;
  /** A qué hora es ahora. */
  time: string;
  /** Cuántas tienen lugar: a quienes avisa el cambio si no ha empezado. */
  alumnas: number;
  /** Las que pueden darla, en el orden del equipo, con lo que dan ese día (para «Da la mañana»). */
  coaches: CoachParaClase[];
};

export async function coachesParaClase(db: DbOrTx, e: Equipo, classId: string, now: Date, opts: { storage?: Pick<PhotoStorage, 'url'> } = {}): Promise<CoachesDeLaClase> {
  puede(e, 'clases.coach');
  const [cls] = isUuid(classId) ? await db.select().from(classSession).where(eq(classSession.id, classId)) : [];
  if (!cls || !acceso(e, cls, now, await getBookingRules(db)).ver) throw new UserFacingError(NO_ENCONTRADA);
  // Con los textos de `changeCoachInTx`: lo mismo que diría al guardar.
  if (cls.status !== 'programada') throw new UserFacingError('Esta clase ya estaba cancelada.');
  if (termino(cls, now)) throw new UserFacingError('Esta clase ya terminó.');
  const delDia = await db
    .select({ id: classSession.id, coachId: classSession.coachId, startsAt: classSession.startsAt, durationMinutes: classSession.durationMinutes })
    .from(classSession)
    .where(and(eq(classSession.localDate, cls.localDate), eq(classSession.status, 'programada')));
  const ids = await db
    .select({ id: teamMember.id })
    .from(teamMember)
    .where(and(eq(teamMember.kind, 'instructora'), isNull(teamMember.removedAt)))
    .orderBy(asc(teamMember.sortOrder), asc(teamMember.name), asc(teamMember.id));
  const time = studioTime(cls.startsAt);
  const libres = ids.filter(
    ({ id }) =>
      id !== cls.coachId &&
      !chocaEnElDia(
        delDia.filter((c) => c.coachId === id),
        cls.localDate,
        time,
        cls.durationMinutes,
      ),
  );
  // Su hora de siempre: la de su renglón del horario (también si la movió un horario nuevo); sin él, la que tenía antes de moverla.
  const [slot] = cls.slotId ? await db.select({ time: scheduleSlot.startTime }).from(scheduleSlot).where(eq(scheduleSlot.id, cls.slotId)) : [];
  const suHora = slot?.time ?? studioTime(cls.movedFrom ?? cls.startsAt);
  const semana = addDays(cls.localDate, 7);
  const deSiempre = (await horasPara(db, semana, semana)).get(semana)?.find((h) => h.startTime === suHora)?.coachId;
  const vistas = await coachViews(db, [cls.coachId, ...(deSiempre ? [deSiempre] : []), ...libres.map((c) => c.id)], opts.storage);
  const vista = (id: string) => vistas.find((v) => v.id === id)!;
  const [{ n }] = await db
    .select({ n: count() })
    .from(booking)
    .where(and(eq(booking.classId, cls.id), eq(booking.status, 'reservada')));
  const da = (id: string, t: Turno) => delDia.some((c) => c.coachId === id && turnoDe(studioTime(c.startsAt)) === t);
  const sinCuenta = await coachesSinCuenta(db, libres.map((c) => c.id));
  return {
    actual: vista(cls.coachId),
    deSiempre: deSiempre ? vista(deSiempre).short : null,
    time,
    alumnas: n,
    coaches: libres.map(({ id }) => ({ ...vista(id), manana: da(id, 'manana'), tarde: da(id, 'tarde'), sinCuenta: sinCuenta.has(id) })),
  };
}
