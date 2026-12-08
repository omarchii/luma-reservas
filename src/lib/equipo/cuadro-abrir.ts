import { and, asc, count, eq, isNull } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { classSession, reformer, teamMember } from '@/db/schema';
import { loadEstudio } from '@/lib/alumna/estudio';
import { coachViews, type CoachView } from '@/lib/alumna/horario';
import { armadoHasta, aunSinClases } from '@/lib/booking/clase-extra';
import { reservaCerrada, veLaAlumna } from '@/lib/booking/decide';
import { diasAbiertos } from '@/lib/booking/dias-abiertos';
import { horasPara } from '@/lib/booking/horario-version';
import { HORAS_PARA_ABRIR, chocaEnElDia, horasDeSiempre } from '@/lib/booking/huecos';
import { getBookingRules } from '@/lib/booking/rules';
import { addDays, isRealDate, studioDate, studioInstant, studioTime, weekdayOf } from '@/lib/booking/time';
import { turnoDe, type Turno } from '@/lib/booking/turno';
import { UserFacingError } from '@/lib/errors';
import type { PhotoStorage } from '@/lib/photos/storage';
import { puede, type Equipo } from './acceso';

/*
 * Lo que pide el cuadro «Abrir una clase» de un día (bloque 6, `abrir6`; spec del panel, sección 6.2). Una lectura corta y
 * no una llave más de la semana: celular no tiene semana y abre desde el día, y las tachadas se leen al abrir el cuadro.
 * Pide `clases.abrir`. Sin alumnas ni salud.
 */

export type HoraParaAbrir = {
  /** "06:00" … "21:00". */
  time: string;
  /** Una hora de siempre de ese día (si no trae, de la semana; lectura 3): sale primero, con «De siempre». */
  deSiempre: boolean;
  /** Se puede elegir. Tachada: ya tiene clase o se encimaría con una, o (hoy) ya no se puede reservar. */
  libre: boolean;
};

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
  /** Quienes pueden darla: las instructoras que siguen en el equipo, en su orden (y por nombre si empatan), con su foto. */
  coaches: CoachView[];
  /** Con cuántos lugares se abre: los reformers en uso («Se abre con 5 lugares…»). */
  cupo: number;
  /** Las alumnas ya ven ese día (si no: «…se reserva cuando se abra ese día»). */
  loVen: boolean;
  /** La duración con que se abre (la más común del horario). */
  durationMinutes: number;
};

export async function cuadroAbrirClase(db: DbOrTx, e: Equipo, fecha: string, now: Date, opts: { storage?: Pick<PhotoStorage, 'url'> } = {}): Promise<CuadroAbrir> {
  puede(e, 'clases.abrir');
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
  const horas = HORAS_PARA_ABRIR.map((time) => ({
    time,
    deSiempre: deSiempre.has(time),
    libre: !chocaEnElDia(enPie, fecha, time, duracion) && !reservaCerrada(studioInstant(fecha, time), now, rules),
  }));
  const ids = await db
    .select({ id: teamMember.id })
    .from(teamMember)
    .where(and(eq(teamMember.kind, 'instructora'), isNull(teamMember.removedAt)))
    .orderBy(asc(teamMember.sortOrder), asc(teamMember.name), asc(teamMember.id));
  const coaches = await coachViews(db, ids.map((c) => c.id), opts.storage);
  // Una coach dada de baja o que ya no es instructora no se ofrece: la pantalla no la preselecciona (revisión de la 6b).
  const daElTurno = (t: Turno) => {
    const id = enPie.find((c) => turnoDe(studioTime(c.startsAt)) === t)?.coachId;
    return id !== undefined && coaches.some((c) => c.id === id) ? id : null;
  };
  const [{ n }] = await db.select({ n: count() }).from(reformer).where(eq(reformer.inUse, true));
  const loVen = veLaAlumna(fecha, today, rules, await diasAbiertos(db, today));
  return { fecha, horas, manana: daElTurno('manana'), tarde: daElTurno('tarde'), coaches, cupo: n, loVen, durationMinutes: duracion };
}
