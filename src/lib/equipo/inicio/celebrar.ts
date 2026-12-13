import { and, eq, inArray, isNotNull, lt, or } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { booking, classSession, student } from '@/db/schema';
import { coachViews, type CoachView } from '@/lib/alumna/horario';
import { getBookingRules } from '@/lib/booking/rules';
import { addDays, studioDate, studioInstant, studioTime } from '@/lib/booking/time';
import { termino, type Equipo } from '../acceso';

export type SenaCelebrar = 'cumple' | 'meta' | 'primera';
export type Celebrar = {
  alumna: { id: string; name: string; lastName: string; image: string | null };
  sena: SenaCelebrar;
  /** Cumple años y su clase de hoy es además una meta o la primera: la hoja lo suma. Con otra seña, o si no viene, null. */
  tambien: Exclude<SenaCelebrar, 'cumple'> | null;
  /** El número de su clase de hoy (para «Clase 25 de Sofía»), o null si no viene. */
  numero: number | null;
  /** `coach.short` es el nombre de todos los días («con Mary Tere»); su foto va en el boleto de la hoja. `terminada`, a la hora con la que se leyó. */
  clase: { id: string; localDate: string; time: string; startsAt: Date; terminada: boolean; coach: CoachView } | null;
  /** Solo de quien no viene (es lo que enseña su hoja) y solo con «Ver las alumnas». */
  telefono: string | null;
};

const esBisiesto = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

/** Cumple hoy (por día y mes). Quien nació un 29 de febrero se celebra el 28 en los años que no son bisiestos. */
export function cumpleHoy(birthDate: string, hoy: string): boolean {
  const md = birthDate.slice(5);
  if (md === '02-29' && !esBisiesto(Number(hoy.slice(0, 4)))) return hoy.slice(5) === '02-28';
  return md === hoy.slice(5);
}

/**
 * El número de una clase: sus reservas `tomada` de antes, más sus reservas en pie de hoy que empiezan antes, más uno.
 * La propia clase no se cuenta (solo lo que empieza antes). Mismo criterio que Tu camino: solo `tomada` en lo pasado.
 */
export function numeroDeClase(reservas: { startsAt: Date; status: string; deHoy: boolean }[], startsAt: Date): number {
  return reservas.filter((r) => r.startsAt < startsAt && (r.status === 'tomada' || (r.deHoy && r.status === 'reservada'))).length + 1;
}

/** Una seña por alumna: cumpleaños, meta (las de Tu camino sin el 1), primera clase (aunque quiten el 1 de `metas`). */
export function senaCelebrar(x: { cumple: boolean; numero: number | null }, metas: number[]): SenaCelebrar | null {
  if (x.cumple) return 'cumple';
  if (x.numero !== null && x.numero !== 1 && metas.includes(x.numero)) return 'meta';
  if (x.numero === 1) return 'primera';
  return null;
}

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const nombre = (x: Celebrar) => `${x.alumna.name} ${x.alumna.lastName}`;

/**
 * Las que vienen, por la hora de su clase; al final las que no vienen. Con la misma hora (o sin clase), por nombre y,
 * si se llaman igual, por id: dos cargas dan siempre el mismo orden.
 */
function ordenar(a: Celebrar, b: Celebrar): number {
  const porClase = a.clase ? (b.clase ? +a.clase.startsAt - +b.clase.startsAt : -1) : b.clase ? 1 : 0;
  return porClase || nombre(a).localeCompare(nombre(b), 'es') || cmp(a.alumna.id, b.alumna.id);
}

/**
 * Para celebrar hoy (5.4). Gerencia y Recepción (`clases.ver_todas`): todas; la coach (`clases.ver_propias`): solo las
 * de sus clases de hoy. Quien cumple y no viene, con su teléfono, solo con `alumnas.ver`. Orden: las que vienen por la
 * hora de su clase; al final las que no vienen, por nombre.
 */
export async function leerCelebrar(db: DbOrTx, e: Equipo, now: Date): Promise<Celebrar[]> {
  const todas = e.permissions.has('clases.ver_todas');
  if (!todas && !e.permissions.has('clases.ver_propias')) return [];
  const conFicha = e.permissions.has('alumnas.ver');
  const hoy = studioDate(now);
  const { metas } = await getBookingRules(db);

  // Quién viene hoy: reserva en pie en una clase de hoy no cancelada (de esta persona, si es coach).
  const hoyRows = await db
    .select({ studentId: booking.studentId, classId: classSession.id, localDate: classSession.localDate, startsAt: classSession.startsAt, durationMinutes: classSession.durationMinutes, closedAt: classSession.closedAt, coachId: classSession.coachId })
    .from(booking)
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .where(and(eq(classSession.localDate, hoy), eq(classSession.status, 'programada'), inArray(booking.status, ['reservada', 'tomada'])));
  const vienen = hoyRows.filter((r) => todas || r.coachId === e.coachId);
  const ids = [...new Set(vienen.map((r) => r.studentId))];

  // Quién cumple hoy, entre las activas (se compara en JS por el 29 de febrero).
  const cumplen = (await db.select({ id: student.id, birthDate: student.birthDate }).from(student).where(and(eq(student.active, true), isNotNull(student.birthDate))))
    .flatMap((s) => (s.birthDate !== null && cumpleHoy(s.birthDate, hoy) ? [s.id] : []));
  const visibles = new Set([...ids, ...(todas && conFicha ? cumplen : cumplen.filter((id) => ids.includes(id)))]);
  if (visibles.size === 0) return [];

  // Las reservas de quienes vienen, para el número de cada clase de hoy. El corte de la consulta es la medianoche de
  // Cancún (no la de UTC) y solo acota; el corte fino lo hace `numeroDeClase`.
  const previas = ids.length
    ? await db
        .select({ studentId: booking.studentId, startsAt: classSession.startsAt, status: booking.status, localDate: classSession.localDate })
        .from(booking)
        .innerJoin(classSession, eq(classSession.id, booking.classId))
        .where(
          and(
            inArray(booking.studentId, ids),
            lt(classSession.startsAt, studioInstant(addDays(hoy, 1), '00:00')),
            or(eq(booking.status, 'tomada'), and(eq(booking.status, 'reservada'), eq(classSession.localDate, hoy), eq(classSession.status, 'programada'))),
          ),
        )
    : [];
  const datos = await db
    .select({ id: student.id, name: student.name, lastName: student.lastName, image: student.image, phone: student.phone })
    .from(student)
    .where(inArray(student.id, [...visibles]));
  const cumpleSet = new Set(cumplen);
  const coaches = new Map((await coachViews(db, vienen.map((r) => r.coachId))).map((c) => [c.id, c]));

  const out: Celebrar[] = [];
  for (const s of datos) {
    const suyas = vienen.filter((r) => r.studentId === s.id).sort((a, b) => +a.startsAt - +b.startsAt);
    const reservas = previas.filter((p) => p.studentId === s.id).map((p) => ({ startsAt: p.startsAt, status: p.status, deHoy: p.localDate === hoy }));
    let elegida: { clase: (typeof suyas)[number]; numero: number; sena: SenaCelebrar; tambien: Celebrar['tambien'] } | null = null;
    for (const c of suyas) {
      const numero = numeroDeClase(reservas, c.startsAt);
      const sena = senaCelebrar({ cumple: cumpleSet.has(s.id), numero }, metas);
      if (sena) {
        // Sin el cumpleaños, lo que sería: así respeta las metas del estudio.
        const tambien = sena === 'cumple' ? (senaCelebrar({ cumple: false, numero }, metas) as Celebrar['tambien']) : null;
        elegida = { clase: c, numero, sena, tambien };
        break; // si tiene dos clases hoy, cuenta la primera que dé una seña
      }
    }
    // Sin clase de hoy solo entra quien cumple, y solo para quien ve todas las clases y las fichas.
    if (!elegida && !(cumpleSet.has(s.id) && suyas.length === 0 && conFicha && todas)) continue;
    out.push({
      alumna: { id: s.id, name: s.name, lastName: s.lastName, image: s.image },
      sena: elegida?.sena ?? 'cumple', // sin seña de clase solo llega aquí quien cumple y no viene (la condición de arriba)
      tambien: elegida?.tambien ?? null,
      numero: elegida?.numero ?? null,
      clase: elegida ? { id: elegida.clase.classId, localDate: elegida.clase.localDate, time: studioTime(elegida.clase.startsAt), startsAt: elegida.clase.startsAt, terminada: termino(elegida.clase, now), coach: coaches.get(elegida.clase.coachId)! } : null,
      telefono: conFicha && !elegida ? s.phone : null,
    });
  }
  return out.sort(ordenar);
}
