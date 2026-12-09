import { and, eq, sql } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { booking, classSession, reformer } from '@/db/schema';
import { cancelarHorasDeLaClase } from '@/lib/booking/decide';
import { getBookingRules } from '@/lib/booking/rules';
import { addDays, studioDate, studioTime, timeLabel } from '@/lib/booking/time';
import type { PhotoStorage } from '@/lib/photos/storage';
import { isUuid } from '@/lib/validation';
import { notaPartes } from './clase';
import { laOLas } from './fechas';
import { coachViews, dayParts, type CoachView, type DayParts } from './horario';
import { loadSaldo, type Saldo } from './saldo';

/*
 * La reserva hecha (lectura 12 del plan del 2c): `/clase/<id>/hecha`. Solo lee, y todo lo que sale de aquí se
 * puede mandar al navegador.
 */

export type Hecha = {
  classId: string;
  date: string;
  time: string;
  duration: number;
  day: DayParts;
  coach: CoachView;
  reformer: number;
  /** El tercer dato del boleto en celular: «Te quedan · 7 clases». */
  quedan: { label: string; value: string };
  /** Abajo del boleto en computadora. */
  frase: string;
  /** Es su primera reserva (lectura 13). */
  first: boolean;
  /** Las notas de abajo en celular. */
  notas: string[];
  /** El aviso de ejemplo de «¿Te recordamos tu clase?». */
  ejemplo: string;
  recordatorioHoras: number;
};

export function quedanDe(s: Saldo): { label: string; value: string; frase: string } {
  if (s.kind === 'clases') return { label: 'Te quedan', value: `${s.quedan} ${s.quedan === 1 ? 'clase' : 'clases'}`, frase: s.quedan === 1 ? 'Te queda 1 clase.' : `Te quedan ${s.quedan} clases.` };
  if (s.kind === 'ilimitado') return { label: 'Paquete', value: 'Ilimitado', frase: '' };
  return { label: 'Te quedan', value: '0 clases', frase: 'Era tu última clase.' };
}

/** La reserva hecha de esa clase, si la alumna tiene ahí una reserva en pie. */
export async function loadHecha(db: DbOrTx, classId: string, studentId: string, now: Date, opts: { storage?: Pick<PhotoStorage, 'url'> } = {}): Promise<Hecha | null> {
  if (!isUuid(classId)) return null;
  const [row] = await db
    .select({ localDate: classSession.localDate, startsAt: classSession.startsAt, durationMinutes: classSession.durationMinutes, coachId: classSession.coachId, number: reformer.number })
    .from(booking)
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .innerJoin(reformer, eq(reformer.id, booking.reformerId))
    .where(and(eq(booking.classId, classId), eq(booking.studentId, studentId), eq(booking.status, 'reservada')));
  if (!row) return null;
  const today = studioDate(now);
  const rules = await getBookingRules(db);
  const [coach] = await coachViews(db, [row.coachId], opts.storage);
  // Todas sus reservas, en cualquier estado: la primera de su vida es la única que tiene.
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(booking).where(eq(booking.studentId, studentId));
  const q = quedanDe(await loadSaldo(db, studentId, now));
  const time = studioTime(row.startsAt);
  const day = dayParts(row.localDate, today);
  const cuando = row.localDate === today ? 'hoy' : row.localDate === addDays(today, 1) ? 'mañana' : `el ${day.title.toLowerCase()}`;
  // Las mismas frases que la nota de Elegir lugar (`notaClase`), con el singular y sin ceros.
  const { llega, cancela } = notaPartes({ ...rules, cancelarHoras: cancelarHorasDeLaClase(row.startsAt, rules) });
  return {
    classId,
    date: row.localDate,
    time,
    duration: row.durationMinutes,
    day,
    coach,
    reformer: row.number,
    quedan: { label: q.label, value: q.value },
    frase: ['Ya está en Mis clases.', q.frase].filter(Boolean).join(' '),
    first: n === 1,
    notas: [llega, 'Trae calcetas antiderrapantes y agua.', cancela],
    ejemplo: `Tu clase es ${cuando} a ${laOLas(time)} ${timeLabel(time)} con ${coach.short}. Reformer ${row.number}.`,
    recordatorioHoras: rules.recordatorioHoras,
  };
}
