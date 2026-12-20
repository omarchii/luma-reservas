import { and, asc, eq, gt, gte, inArray, isNotNull, lte, or } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { booking, classSession, reformer, teamMember, waitlistEntry } from '@/db/schema';
import { coachFirstName, coachShortName } from '@/lib/booking/coach-name';
import { HOLDING, takenReformers } from '@/lib/booking/core';
import { miLugarEnPago, type MiLugarEnPago } from '@/lib/compra/lugar';
import { reservaCerrada } from '@/lib/booking/decide';
import { diasAbiertos } from '@/lib/booking/dias-abiertos';
import { getBookingRules, type BookingRules } from '@/lib/booking/rules';
import { addDays, studioDate, studioTime, weekdayOf } from '@/lib/booking/time';
import { turnoDe, type Turno } from '@/lib/booking/turno';
import { DIAS, DOW, MESES, rangeLabel, weekTitle } from '@/lib/alumna/fechas';
import { photoViews } from '@/lib/photos/service';
import { getPhotoStorage, type PhotoStorage } from '@/lib/photos/storage';
import { capitalizar } from '@/lib/text';

// Viven en fechas.ts (las necesita el navegador); aquí conservan su nombre.
export { rangeLabel, weekTitle };

/*
 * El horario de la semana, como lo pintan las pantallas de la alumna (spec 2A, sección 5, «Horario y reservar»).
 * Solo lee: lo que decide (¿puede reservar?, ¿qué paquete?) es del módulo de reglas (src/lib/booking/).
 * Todo lo que sale de aquí se puede mandar al navegador (sin fechas de JavaScript), con sus textos ya puestos:
 * las piezas del navegador solo importan de aquí los tipos (`import type`), porque este archivo lee la base.
 */

export type CoachView = { id: string; name: string; short: string; first: string; photo: string | null };
export type ClassState = 'libre' | 'ultimo' | 'llena' | 'mia' | 'cerrada' | 'paso';
export type ClassView = {
  id: string;
  date: string;
  /** Hora de Cancún: "08:00". */
  time: string;
  coachId: string;
  turno: Turno;
  free: number;
  state: ClassState;
  /** Su reformer, si la clase es suya. */
  myReformer: number | null;
  /** Si está en su lista de espera (2e-espera): anotada (`esperando`) o con una oferta que no ha pasado de su hora (`ofrecida`). */
  lista: 'esperando' | 'ofrecida' | null;
  /** Lo que dice en el horario por día: «3 lugares», «Último lugar», «Tu lugar · 3», «Reservas cerradas». */
  label: string;
  /**
   * Su lugar apartado mientras paga en línea en esta clase (spec 3b §4, «Salir», y §5); solo está si hay. Las cuentas de
   * lugares lo cuentan ocupado también para ella (como su oferta): con esto, la pantalla sabe que es suyo (huecos H1/H6).
   */
  pagando?: MiLugarEnPago;
};
export type DayParts = {
  date: string;
  /** «HOY», «MAR». */
  tag: string;
  day: number;
  /** «Hoy, lunes 30», «Martes 1». */
  title: string;
  /** «Hoy 30», «Mar 1». */
  short: string;
  /** «Hoy · lunes 30», «Martes 1 de diciembre». */
  eyebrow: string;
  /** Como `eyebrow`, sin el mes: «Hoy · lunes 30», «Miércoles 2». Solo la columna de la lista de espera (G26). */
  eyebrowDia: string;
  /** «Lunes 30 de noviembre». */
  long: string;
  /** «Noviembre 2026». */
  month: string;
};
export type DayView = DayParts & { classes: ClassView[]; /** Tiene ese día una clase suya que todavía no empieza (estado `mia`); una suya que ya pasó no cuenta. */ mine: boolean };
export type Horario = {
  today: string;
  days: DayView[];
  coaches: CoachView[];
  /** «30 nov – 5 dic» (computadora). */
  range: string;
  /** El último día de la ventana de siempre: hoy + `abreDias` (lectura 1). Después de él, ve y reserva también los de `abiertos`. */
  hasta: string;
  abreDias: number;
  /**
   * Los días después de `hasta` que el equipo abrió antes (D-35), en orden: ya se ven y se reservan. Entre `hasta` y ellos
   * puede haber días sin abrir (salteados). El calendario que se desliza con más de 7 días espera su dibujo (3a).
   * También los que traen una clase abierta sola (F1): de esos solo sale esa clase.
   */
  abiertos: string[];
};

const parts = (date: string) => date.split('-').map(Number) as [number, number, number];

/** Cómo se nombra un día en cada lugar de las pantallas. `today` es el día de Cancún de hoy. */
export function dayParts(date: string, today: string): DayParts {
  const w = weekdayOf(date);
  const [y, m, d] = parts(date);
  const hoy = date === today;
  return {
    date,
    tag: hoy ? 'HOY' : DOW[w],
    day: d,
    title: hoy ? `Hoy, ${DIAS[w]} ${d}` : `${capitalizar(DIAS[w])} ${d}`,
    short: hoy ? `Hoy ${d}` : `${capitalizar(DOW[w].toLowerCase())} ${d}`,
    eyebrow: hoy ? `Hoy · ${DIAS[w]} ${d}` : `${capitalizar(DIAS[w])} ${d} de ${MESES[m - 1]}`,
    eyebrowDia: hoy ? `Hoy · ${DIAS[w]} ${d}` : `${capitalizar(DIAS[w])} ${d}`,
    long: `${capitalizar(DIAS[w])} ${d} de ${MESES[m - 1]}`,
    month: `${capitalizar(MESES[m - 1])} ${y}`,
  };
}

/** El estado de una clase en el horario (lectura 5). */
export function classState(c: { startsAt: Date; free: number; mine: number | null }, now: Date, rules: Pick<BookingRules, 'cierraMinutos'>): ClassState {
  if (now.getTime() >= c.startsAt.getTime()) return 'paso';
  if (c.mine !== null) return 'mia';
  if (reservaCerrada(c.startsAt, now, rules)) return 'cerrada';
  if (c.free <= 0) return 'llena';
  return c.free === 1 ? 'ultimo' : 'libre';
}

/** Lo que dice una clase en el horario por día: «3 lugares», «Último lugar», «Tu lugar · 3», «Reservas cerradas». */
export function stateLabel(c: Pick<ClassView, 'state' | 'free' | 'myReformer'>): string {
  switch (c.state) {
    case 'mia':
      return `Tu lugar · ${c.myReformer}`;
    case 'ultimo':
      return 'Último lugar';
    case 'llena':
      return 'Llena';
    case 'paso':
      return 'Ya pasó';
    case 'cerrada':
      return 'Reservas cerradas';
    default:
      return `${c.free} lugares`;
  }
}

/** Las coaches, con su nombre corto y la foto de su ficha (la chica). En el orden en que se piden. */
export async function coachViews(db: DbOrTx, ids: string[], storage: Pick<PhotoStorage, 'url'> = getPhotoStorage()): Promise<CoachView[]> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return [];
  const rows = await db.select({ id: teamMember.id, name: teamMember.name, photoId: teamMember.photoId }).from(teamMember).where(inArray(teamMember.id, unique));
  const photos = await photoViews(db, storage, rows.map((r) => r.photoId));
  const byId = new Map(
    rows.map((r) => [r.id, { id: r.id, name: r.name, short: coachShortName(r.name), first: coachFirstName(r.name), photo: (r.photoId ? photos.get(r.photoId)?.small : null) ?? null }]),
  );
  return unique.map((id) => byId.get(id)).filter((c): c is CoachView => !!c);
}

/**
 * El horario de hoy a hoy + abreDias, más los días que el equipo abrió antes: todo lo que ya se puede reservar (lectura 1;
 * la misma cuenta que `bookingWindow`). Con `studentId`, sus clases salen como suyas.
 */
export async function loadHorario(db: DbOrTx, studentId: string | null, now: Date, opts: { storage?: Pick<PhotoStorage, 'url'>; rules?: BookingRules } = {}): Promise<Horario> {
  const rules = opts.rules ?? (await getBookingRules(db));
  const today = studioDate(now);
  const last = addDays(today, rules.abreDias);
  // Los días que el equipo abrió antes (D-35; plan de la 2b, decisión 5): se ven enteros aunque pasen de `last`, salteados o no.
  const delEquipo = [...(await diasAbiertos(db, addDays(last, 1)))];
  const enVentana = and(gte(classSession.localDate, today), lte(classSession.localDate, last));
  // Las clases abiertas solas (F1): de un día que no ve, solo esas. Su día sale como uno abierto antes (`abiertos`).
  const solas = and(gt(classSession.localDate, last), isNotNull(classSession.abiertaSolaAt));
  const rows = await db
    .select({ id: classSession.id, localDate: classSession.localDate, startsAt: classSession.startsAt, coachId: classSession.coachId })
    .from(classSession)
    .where(and(eq(classSession.status, 'programada'), or(enVentana, solas, ...(delEquipo.length > 0 ? [inArray(classSession.localDate, delEquipo)] : []))))
    .orderBy(asc(classSession.startsAt));
  const abiertos = [...new Set([...delEquipo, ...rows.filter((r) => r.localDate > last).map((r) => r.localDate)])].sort();
  if (rows.length === 0) return { today, days: [], coaches: [], range: '', hasta: last, abreDias: rules.abreDias, abiertos };

  const ids = rows.map((r) => r.id);
  const inUse = await db.select({ id: reformer.id }).from(reformer).where(eq(reformer.inUse, true));
  // La única cuenta de lugares. Con `now`, una oferta vencida no aparta su reformer aunque el reloj aún no la haya
  // marcado (spec, sección 2, «El reloj»).
  const taken = await takenReformers(db, ids, { now });
  const mine = studentId
    ? await db
        .select({ classId: booking.classId, number: reformer.number })
        .from(booking)
        .innerJoin(reformer, eq(reformer.id, booking.reformerId))
        .where(and(eq(booking.studentId, studentId), inArray(booking.classId, ids), inArray(booking.status, HOLDING)))
    : [];

  const myReformer = new Map(mine.map((m) => [m.classId, m.number]));
  // Sus listas de espera (2e-espera). Una oferta pasada de su hora ya no cuenta, igual que en `takenReformers` con `now`.
  const filas = studentId
    ? await db
        .select({ classId: waitlistEntry.classId, status: waitlistEntry.status })
        .from(waitlistEntry)
        .where(
          and(
            eq(waitlistEntry.studentId, studentId),
            inArray(waitlistEntry.classId, ids),
            or(eq(waitlistEntry.status, 'esperando'), and(eq(waitlistEntry.status, 'ofrecida'), gt(waitlistEntry.offerExpiresAt, now))),
          ),
        )
    : [];
  const lista = new Map(filas.map((f) => [f.classId, f.status as 'esperando' | 'ofrecida']));
  const mio = studentId ? await miLugarEnPago(db, studentId) : null;

  const days: DayView[] = [];
  for (const r of rows) {
    const busy = taken.get(r.id)!;
    const free = inUse.filter((x) => !busy.has(x.id)).length;
    const own = myReformer.get(r.id) ?? null;
    const time = studioTime(r.startsAt);
    const state = classState({ startsAt: r.startsAt, free, mine: own }, now, rules);
    // Ya empezada, la fila ya no sirve aunque el reloj aún no la cierre. Con la reserva cerrada sí: una oferta en pie se toma.
    const enLista = state === 'paso' ? null : (lista.get(r.id) ?? null);
    const view: ClassView = { id: r.id, date: r.localDate, time, coachId: r.coachId, turno: turnoDe(time), free, state, myReformer: own, lista: enLista, label: stateLabel({ state, free, myReformer: own }) };
    if (mio?.classId === r.id) view.pagando = mio.lugar;
    let day = days.at(-1);
    if (!day || day.date !== r.localDate) {
      day = { ...dayParts(r.localDate, today), classes: [], mine: false };
      days.push(day);
    }
    day.classes.push(view);
    if (view.state === 'mia') day.mine = true;
  }

  const first = days[0].date;
  const end = days.at(-1)!.date;
  return { today, days, coaches: await coachViews(db, rows.map((r) => r.coachId), opts.storage), range: rangeLabel(first, end), hasta: last, abreDias: rules.abreDias, abiertos };
}
