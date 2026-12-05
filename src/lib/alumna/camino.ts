import { and, desc, eq, gt, lte, sql } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { booking, classSession, reformer, teamMember } from '@/db/schema';
import { getBookingRules } from '@/lib/booking/rules';
import { addDays, studioDate, studioTime, weekdayOf } from '@/lib/booking/time';

/** Una clase tomada (regla 9). `date` es el día de Cancún y `time` la hora ("19:00"). */
export type Tomada = { bookingId: string; date: string; time: string; coachId: string; coachName: string; reformer: number; reformerLabel: string };
/** La clase con la que llegó a una meta: la n-ésima tomada (H11). El nombre de la coach, completo (lectura 14). */
export type ClaseDeMeta = { date: string; coachId: string; coachName: string };
export type Meta = { n: number; lograda: boolean; faltan: number; clase: ClaseDeMeta | null };

export type Camino = {
  tomadas: number;
  /** El día de su primera clase tomada (lectura 7), o null. */
  desde: string | null;
  metas: Meta[];
  /** La siguiente meta, o null si ya las logró todas. */
  siguiente: number | null;
  faltan: number;
  /** Sus reservas en pie de hoy a 6 días: para «Con las que ya reservaste, llegas esta semana». */
  reservadasSemana: number;
  coach: { id: string; name: string; veces: number; otras: { id: string; name: string; veces: number }[] } | null;
  reformer: { number: number; label: string; veces: number } | null;
  /** La hora que más se repite y sus días (0 = lunes), hasta dos (lectura 8). */
  horario: { time: string; dias: number[]; veces: number } | null;
  meses: { month: string; n: number }[];
  ultima: Tomada | null;
  /** Todas, de la más nueva a la más vieja (`camino9-lista`). */
  lista: Tomada[];
};

/** Sus clases tomadas, de la más nueva a la más vieja. */
export async function loadTomadas(db: DbOrTx, studentId: string): Promise<Tomada[]> {
  const rows = await db
    .select({
      bookingId: booking.id,
      date: classSession.localDate,
      startsAt: classSession.startsAt,
      coachId: classSession.coachId,
      coachName: teamMember.name,
      reformer: reformer.number,
      reformerLabel: reformer.label,
    })
    .from(booking)
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .innerJoin(reformer, eq(reformer.id, booking.reformerId))
    .innerJoin(teamMember, eq(teamMember.id, classSession.coachId))
    .where(and(eq(booking.studentId, studentId), eq(booking.status, 'tomada')))
    // Si dos empiezan a la misma hora, por la reserva: siempre salen en el mismo orden.
    .orderBy(desc(classSession.startsAt), desc(booking.id));
  return rows.map(({ startsAt, ...r }) => ({ ...r, time: studioTime(startsAt) }));
}

/**
 * Regla 12: cada meta, si ya la logró y cuánto le falta; la siguiente. Con `lista` (sus tomadas como las da
 * `loadTomadas`, de la más nueva a la más vieja), cada meta lograda trae su clase; sin ella (el menú), null.
 */
export function metasDe(tomadas: number, metas: number[], lista: Tomada[] = []): { metas: Meta[]; siguiente: number | null; faltan: number } {
  const siguiente = metas.find((n) => n > tomadas) ?? null;
  return {
    metas: metas.map((n) => {
      const t = tomadas >= n ? lista[lista.length - n] : undefined;
      return { n, lograda: tomadas >= n, faltan: Math.max(0, n - tomadas), clase: t ? { date: t.date, coachId: t.coachId, coachName: t.coachName } : null };
    }),
    siguiente,
    faltan: siguiente === null ? 0 : siguiente - tomadas,
  };
}

/** Agrupa y ordena: el que más se repite primero; si empatan, el de la clase más reciente. */
function masVeces<K>(lista: Tomada[], key: (t: Tomada) => K): { key: K; veces: number; first: Tomada }[] {
  const m = new Map<K, { key: K; veces: number; first: Tomada; idx: number }>();
  lista.forEach((t, idx) => {
    const k = key(t);
    const e = m.get(k);
    if (e) e.veces++;
    else m.set(k, { key: k, veces: 1, first: t, idx });
  });
  return [...m.values()].sort((a, b) => b.veces - a.veces || a.idx - b.idx);
}

/** Su coach, su reformer y su horario (lectura 8). `lista` va de la más nueva a la más vieja. */
export function favoritos(lista: Tomada[]): Pick<Camino, 'coach' | 'reformer' | 'horario'> {
  const coaches = masVeces(lista, (t) => t.coachId);
  const reformers = masVeces(lista, (t) => t.reformer);
  const horas = masVeces(lista, (t) => t.time);
  let horario: Camino['horario'] = null;
  if (horas[0]) {
    const aEsaHora = lista.filter((t) => t.time === horas[0].key);
    const minimo = Math.ceil(aEsaHora.length / 3);
    const dias = masVeces(aEsaHora, (t) => weekdayOf(t.date))
      .filter((d) => d.veces >= minimo && d.veces > 1)
      .slice(0, 2)
      .map((d) => d.key)
      .sort((a, b) => a - b);
    horario = { time: horas[0].key, dias, veces: horas[0].veces };
  }
  return {
    coach: coaches[0]
      ? { id: coaches[0].key, name: coaches[0].first.coachName, veces: coaches[0].veces, otras: coaches.slice(1).map((c) => ({ id: c.key, name: c.first.coachName, veces: c.veces })) }
      : null,
    reformer: reformers[0] ? { number: reformers[0].key, label: reformers[0].first.reformerLabel, veces: reformers[0].veces } : null,
    horario,
  };
}

const nextMonth = (m: string) => {
  const [y, mo] = m.split('-').map(Number);
  return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, '0')}`;
};

/** Cuántas tomó cada mes, del de su primera al de hoy (lectura 9). `month` es "2026-11". */
export function mesAMes(lista: Tomada[], today: string): { month: string; n: number }[] {
  if (lista.length === 0) return [];
  const counts = new Map<string, number>();
  for (const t of lista) counts.set(t.date.slice(0, 7), (counts.get(t.date.slice(0, 7)) ?? 0) + 1);
  const out: { month: string; n: number }[] = [];
  for (let m = lista[lista.length - 1].date.slice(0, 7); m <= today.slice(0, 7); m = nextMonth(m)) out.push({ month: m, n: counts.get(m) ?? 0 });
  return out;
}

/** Tu camino completo. */
export async function loadCamino(db: DbOrTx, studentId: string, now: Date): Promise<Camino> {
  const today = studioDate(now);
  const rules = await getBookingRules(db);
  const lista = await loadTomadas(db, studentId);
  const [{ n }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(booking)
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .where(and(eq(booking.studentId, studentId), eq(booking.status, 'reservada'), eq(classSession.status, 'programada'), gt(classSession.startsAt, now), lte(classSession.localDate, addDays(today, 6))));
  return {
    tomadas: lista.length,
    desde: lista.at(-1)?.date ?? null,
    ...metasDe(lista.length, rules.metas, lista),
    reservadasSemana: n,
    ...favoritos(lista),
    meses: mesAMes(lista, today),
    ultima: lista[0] ?? null,
    lista,
  };
}
