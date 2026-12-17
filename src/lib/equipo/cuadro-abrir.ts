import { and, asc, count, eq, isNull } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { classSession, reformer, teamMember } from '@/db/schema';
import { loadEstudio } from '@/lib/alumna/estudio';
import { coachViews, type CoachView } from '@/lib/alumna/horario';
import { armadoHasta, aunSinClases } from '@/lib/booking/clase-extra';
import { veLaAlumna } from '@/lib/booking/decide';
import { diasAbiertos } from '@/lib/booking/dias-abiertos';
import { horasPara } from '@/lib/booking/horario-version';
import { horasDeSiempre } from '@/lib/booking/huecos';
import { getBookingRules } from '@/lib/booking/rules';
import { addDays, isRealDate, studioDate, studioTime, weekdayOf } from '@/lib/booking/time';
import { turnoDe, type Turno } from '@/lib/booking/turno';
import { UserFacingError } from '@/lib/errors';
import { horasDeTira, type HoraDeTira } from '@/lib/panel/clases/horas';
import type { PhotoStorage } from '@/lib/photos/storage';
import { puedeAbrir, type Equipo } from './acceso';
import { coachesSinCuenta } from './avisos-coach';

/*
 * Lo que pide el cuadro «Abrir una clase» de un día (bloque 6, `abrir6`; spec del panel, sección 6.2). Una lectura corta y
 * no una llave más de la semana: celular no tiene semana y abre desde el día, y las tachadas se leen al abrir el cuadro.
 * Pide `clases.abrir`. Sin alumnas ni salud.
 */

/**
 * Una hora de la tira (`horasDeTira`): `libre`, o tachada con `porque`: «ya hay clase» (ya tiene clase o se encimaría con
 * una) o «ya pasó» (ya pasó o ya no se puede reservar).
 */
export type HoraParaAbrir = HoraDeTira & {
  /** Una hora de siempre de ese día (si no trae, de la semana; lectura 3): la tira abre en la primera libre. */
  deSiempre: boolean;
};

/** `sinCuenta`: no tiene cuenta activa en el panel, así que no le llega el aviso (`coachesSinCuenta`): «… avísale tú.». */
export type CoachParaAbrir = CoachView & { sinCuenta: boolean };

export type CuadroAbrir = {
  fecha: string;
  /** Las 16 horas en punto, en orden. */
  horas: HoraParaAbrir[];
  /**
   * Quién da la mañana y la tarde ese día (el sol y la luna): la coach de la primera clase en pie del turno, si sigue entre
   * `coaches`; `null`, nadie.
   */
  manana: string | null;
  tarde: string | null;
  /**
   * Si ese día no queda ninguna clase en pie (todas canceladas o cerradas, o un domingo sin clases), quién pone en cada turno
   * el horario de siempre que vale en esa fecha: la coach de la primera hora del turno (con varias coaches en un turno, la de
   * la hora más temprana), si sigue entre `coaches`; `null`, nadie. Con alguna clase en pie va `null` y manda la clase. Solo
   * para elegir la coach con que abre «Agregar una clase» (`coachDelTurno`; decisión del usuario del 2026-12-16): no cambia el
   * sol y la luna, que dicen quién da las clases de ese día.
   */
  delHorario: { manana: string | null; tarde: string | null } | null;
  /** Quienes pueden darla: las instructoras que siguen en el equipo, en su orden (y por nombre si empatan), con su foto. */
  coaches: CoachParaAbrir[];
  /** Con cuántos lugares se abre: los reformers en uso («Se abre con 5 lugares…»). */
  cupo: number;
  /** Las alumnas ya ven ese día (si no: «…se reserva cuando se abra ese día»). */
  loVen: boolean;
  /** La duración con que se abre (la más común del horario). */
  durationMinutes: number;
};

export async function cuadroAbrirClase(db: DbOrTx, e: Equipo, fecha: string, now: Date, opts: { storage?: Pick<PhotoStorage, 'url'> } = {}): Promise<CuadroAbrir> {
  puedeAbrir(e);
  if (!isRealDate(fecha)) throw new UserFacingError('Revisa la fecha.');
  const today = studioDate(now);
  if (fecha < today) throw new UserFacingError('Este día ya pasó.');
  // Como `abrirClase`: solo hasta lo que el reloj ya creó.
  const hasta = await armadoHasta(db);
  if (hasta === null || fecha > hasta) throw new UserFacingError(aunSinClases(hasta));
  const rules = await getBookingRules(db);
  const lunes = addDays(fecha, -weekdayOf(fecha));
  const siempre = await horasPara(db, lunes, addDays(lunes, 6));
  const deSiempre = new Set(horasDeSiempre(siempre, fecha));
  const enPie = await db
    .select()
    .from(classSession)
    .where(and(eq(classSession.localDate, fecha), eq(classSession.status, 'programada')))
    .orderBy(asc(classSession.startsAt));
  const duracion = (await loadEstudio(db, now)).minutos;
  // Tachadas: las que se encimarían con una clase en pie y las que ya no se pueden reservar (`reservaCerrada`).
  const horas = horasDeTira({ fecha, duracion, enPie, ahora: now, cierraMinutos: rules.cierraMinutos }).map((h) => ({ ...h, deSiempre: deSiempre.has(h.time) }));
  const ids = await db
    .select({ id: teamMember.id })
    .from(teamMember)
    .where(and(eq(teamMember.kind, 'instructora'), isNull(teamMember.removedAt)))
    .orderBy(asc(teamMember.sortOrder), asc(teamMember.name), asc(teamMember.id));
  const sinCuenta = await coachesSinCuenta(db, ids.map((c) => c.id));
  const coaches = (await coachViews(db, ids.map((c) => c.id), opts.storage)).map((c) => ({ ...c, sinCuenta: sinCuenta.has(c.id) }));
  // Una coach dada de baja o que ya no es instructora no se ofrece: la pantalla no la preselecciona (revisión de la 6b).
  const sigue = (id: string | undefined) => (id !== undefined && coaches.some((c) => c.id === id) ? id : null);
  const daElTurno = (t: Turno) => sigue(enPie.find((c) => turnoDe(studioTime(c.startsAt)) === t)?.coachId);
  // El horario de siempre ya leído arriba (`horasPara`, en orden de hora): sin otra consulta. Sin caer en el de la semana,
  // como `horasDeSiempre`: el domingo sin horario se queda sin nadie.
  // De cada turno, la coach de la primera hora que sigue entre las coaches: si la de la primera ya no está, la de la siguiente.
  const propias = siempre.get(fecha) ?? [];
  const delTurno = (t: Turno) => sigue(propias.filter((h) => h.turno === t).map((h) => h.coachId).find((id) => coaches.some((c) => c.id === id)));
  const delHorario = enPie.length > 0 ? null : { manana: delTurno('manana'), tarde: delTurno('tarde') };
  const [{ n }] = await db.select({ n: count() }).from(reformer).where(eq(reformer.inUse, true));
  const loVen = veLaAlumna(fecha, today, rules, await diasAbiertos(db, today));
  return { fecha, horas, manana: daElTurno('manana'), tarde: daElTurno('tarde'), delHorario, coaches, cupo: n, loVen, durationMinutes: duracion };
}
