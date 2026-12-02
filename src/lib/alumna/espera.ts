import { and, asc, desc, eq, gt, inArray, lt, or, sql } from 'drizzle-orm';
import type { Db, DbOrTx } from '@/db';
import { classSession, reformer, studentNotification, teamMember, waitlistEntry } from '@/db/schema';
import { assertBookable } from '@/lib/booking/book';
import { availablePackage, loadPackages, takenReformers, usedThatDay, type ClassRow } from '@/lib/booking/core';
import { modoEspera, pickPackage, type PackageView } from '@/lib/booking/decide';
import { tiempoKey } from '@/lib/booking/notices';
import { settleDueOffers } from '@/lib/booking/offers';
import { getBookingRules, type BookingRules } from '@/lib/booking/rules';
import { studioDate, studioTime, timeLabel } from '@/lib/booking/time';
import { SIN_CLASE_PARA_ANOTARSE, TODAVIA_HAY_LUGAR } from '@/lib/booking/waitlist';
import { UserFacingError } from '@/lib/errors';
import type { PhotoStorage } from '@/lib/photos/storage';
import { isUuid } from '@/lib/validation';
import { creditFor } from './clase';
import { loadHorario, type ClassView, type CoachView } from './horario';
import { errorSummary } from './safe-log';
import { clasesQuedan } from './saldo';

/*
 * La lista de espera, como la pintan las pantallas de la alumna (spec 2A, regla 7 y sección 5, «Lista de espera»).
 * Lo que decide (anotarse, ofrecer por turnos o avisar a todas, vencer, tomar, soltar) es del módulo de reglas:
 * `src/lib/booking/waitlist.ts` y `offers.ts`. Aquí se lee y se traduce. Como `horario.ts`, lo que sale de aquí se
 * puede mandar al navegador: las horas van como texto (ISO), sin fechas de JavaScript.
 */

const OPEN = ['esperando', 'ofrecida'];

/** Una oferta en pie: el reformer apartado, hasta cuándo y qué pasa con su saldo si lo toma. */
export type Oferta = {
  reformer: number;
  /** Hasta cuándo, en ISO. El reloj cuenta con esto y con la hora del servidor (lectura 8), no con la del aparato. */
  expiresAt: string;
  /** «9:30 AM», para «Te lo guardamos hasta las 9:30 AM». */
  hasta: string;
  /** «Usas 1 clase de tu paquete y te quedan 6» (`ofertaUsa`). */
  usa: string;
};

/**
 * Lo que pasa con su saldo si toma el lugar («Usas 1 clase de tu paquete y te quedan 6», línea de dirección).
 * El paquete sale de la misma regla que usa `acceptOffer` (`pickPackage`, reglas 1 y 2) y lo que le queda se cuenta
 * como el saldo (`clasesQuedan`). Sin clase para ese día, la frase de Elegir lugar (`creditFor`): si toca «Tomar mi
 * lugar», el lugar pasa a la siguiente (lectura 14).
 */
export function ofertaUsa(pkgs: PackageView[], date: string, used: Record<string, number>, rules: Pick<BookingRules, 'ilimitadoPorDia'>, today: string): string {
  const credit = creditFor(pkgs, date, used, rules, today);
  if (credit.kind === 'sin') return credit.text;
  if (pickPackage(pkgs, date, used, rules)?.classes === null) return 'Va con tu Ilimitado';
  const left = clasesQuedan(pkgs, today) - 1;
  if (left <= 0) return 'Usas tu última clase';
  return `Usas 1 clase de tu paquete y te ${left === 1 ? 'queda 1' : `quedan ${left}`}`;
}

/** Su lugar en la fila: 1 más las que llegaron antes y siguen en ella, esperando o con oferta (lectura 12). */
async function lugarEnFila(db: DbOrTx, classId: string, position: number): Promise<number> {
  const [r] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(waitlistEntry)
    .where(and(eq(waitlistEntry.classId, classId), inArray(waitlistEntry.status, OPEN), lt(waitlistEntry.position, position)));
  return r.n + 1;
}

async function ofertaDe(db: DbOrTx, studentId: string, p: { date: string; reformer: number; expiresAt: Date }, pkgs: PackageView[], rules: BookingRules, today: string): Promise<Oferta> {
  return {
    reformer: p.reformer,
    expiresAt: p.expiresAt.toISOString(),
    hasta: timeLabel(studioTime(p.expiresAt)),
    usa: ofertaUsa(pkgs, p.date, await usedThatDay(db, studentId, p.date), rules, today),
  };
}

/** ¿Le llegó «Se acabó el tiempo» de esa fila? Solo `expireOffer` lo deja (lectura 4). */
async function tuvoTiempoAcabado(db: DbOrTx, studentId: string, entryId: string): Promise<boolean> {
  const [n] = await db
    .select({ id: studentNotification.id })
    .from(studentNotification)
    .where(and(eq(studentNotification.studentId, studentId), eq(studentNotification.dedupeKey, tiempoKey(entryId))))
    .limit(1);
  return !!n;
}

/**
 * Por qué no se puede anotar (o anotar otra vez), con los textos y en el orden de `joinWaitlist`; null si puede.
 * «Ya tienes lugar» y «ya estás en la lista» no se revisan aquí: la página resuelve antes esos casos (lectura 9)
 * y `joinWaitlist` los frena igual. Se puede hasta que empieza la clase (lectura 18).
 */
async function porQueNoSeAnota(db: DbOrTx, cls: ClassRow, studentId: string, rules: BookingRules, now: Date): Promise<string | null> {
  try {
    assertBookable(cls, now, rules);
  } catch (err) {
    if (err instanceof UserFacingError) return err.message;
    throw err;
  }
  const inUse = await db.select({ id: reformer.id }).from(reformer).where(eq(reformer.inUse, true));
  const taken = (await takenReformers(db, [cls.id], { now })).get(cls.id)!;
  if (inUse.some((r) => !taken.has(r.id))) return TODAVIA_HAY_LUGAR;
  if (!(await availablePackage(db, studentId, cls.localDate, rules))) return SIN_CLASE_PARA_ANOTARSE;
  return null;
}

export type EsperaEstado = 'nada' | 'en_lista' | 'ofrecida' | 'tiempo';

/** La lista de espera de una clase, para esa alumna (`/clase/[id]`). */
export type Espera = {
  /** `nada`: no está en la lista. `en_lista`: anotada. `ofrecida`: se liberó su lugar. `tiempo`: se le acabó el tiempo. */
  estado: EsperaEstado;
  /** Cómo se reparte ahora un lugar que se libere (lectura 17): por turnos o para todas. Cambia los textos de «llena». */
  modo: 'turnos' | 'todas';
  /** Su fila, en `en_lista`, `ofrecida` y `tiempo`. */
  entryId: string | null;
  /** Su lugar en la fila, solo con `en_lista` y la regla `esperaEnsenaLugar` encendida (lectura 12). */
  lugar: number | null;
  oferta: Oferta | null;
  /** Con `nada` y `tiempo`: por qué no se puede anotar, con el texto de `joinWaitlist`; null si puede. */
  noPuedeAnotarse: string | null;
  /** Con `nada` y `tiempo`: las clases de ese día que sí tienen lugar (lectura 10), con sus coaches. */
  otras: ClassView[];
  coaches: CoachView[];
  /** «Tendrás 30 minutos para tomar el lugar» (regla `esperaMinutosOferta`). */
  minutosOferta: number;
  /** La hora del servidor al leer, en ISO (lectura 8). */
  ahora: string;
};

/**
 * La lista de espera de una clase, para esa alumna. null si la clase no existe.
 * Antes de leer vence, como lo haría el reloj, las ofertas de esa clase que ya pasaron de su hora (`settleDueOffers`:
 * su aviso sale y el lugar pasa a la siguiente), para que lo que se ve sea lo que pasaría al tocar (lectura 5).
 * Si eso choca con otra operación, la página sale igual. Por eso recibe la base y no una transacción.
 */
export async function loadEspera(db: Db, classId: string, studentId: string, now: Date, opts: { storage?: Pick<PhotoStorage, 'url'> } = {}): Promise<Espera | null> {
  if (!isUuid(classId)) return null;
  try {
    await settleDueOffers(db, classId, now);
  } catch (err) {
    console.error('[alumna] no se pudieron vencer las ofertas al abrir la clase:', errorSummary(err));
  }
  const [cls] = await db.select().from(classSession).where(eq(classSession.id, classId));
  if (!cls) return null;
  const rules = await getBookingRules(db);
  const base: Espera = {
    estado: 'nada',
    modo: modoEspera(cls.startsAt, now, rules),
    entryId: null,
    lugar: null,
    oferta: null,
    noPuedeAnotarse: null,
    otras: [],
    coaches: [],
    minutosOferta: rules.esperaMinutosOferta,
    ahora: now.toISOString(),
  };

  // Su última fila en esta clase: si se anotó otra vez, la nueva.
  const [last] = await db
    .select()
    .from(waitlistEntry)
    .where(and(eq(waitlistEntry.classId, cls.id), eq(waitlistEntry.studentId, studentId)))
    .orderBy(desc(waitlistEntry.position))
    .limit(1);
  if (last?.status === 'esperando') {
    return { ...base, estado: 'en_lista', entryId: last.id, lugar: rules.esperaEnsenaLugar ? await lugarEnFila(db, cls.id, last.position) : null };
  }
  if (last?.status === 'ofrecida' && last.reformerId && last.offerExpiresAt && last.offerExpiresAt.getTime() > now.getTime()) {
    const [r] = await db.select({ number: reformer.number }).from(reformer).where(eq(reformer.id, last.reformerId));
    const oferta = await ofertaDe(db, studentId, { date: cls.localDate, reformer: r.number, expiresAt: last.offerExpiresAt }, await loadPackages(db, studentId), rules, studioDate(now));
    return { ...base, estado: 'ofrecida', entryId: last.id, oferta };
  }

  let out = base;
  // Una oferta que sigue «ofrecida» aquí ya pasó de su hora (no se pudo vencer arriba): para ella, se acabó el tiempo.
  if (last && (last.status === 'ofrecida' || (last.status === 'vencida' && (await tuvoTiempoAcabado(db, studentId, last.id))))) {
    out = { ...base, estado: 'tiempo', entryId: last.id };
  }
  out.noPuedeAnotarse = await porQueNoSeAnota(db, cls, studentId, rules, now);
  const h = await loadHorario(db, studentId, now, { storage: opts.storage, rules });
  const otras = (h.days.find((d) => d.date === cls.localDate)?.classes ?? []).filter((c) => c.id !== cls.id && (c.state === 'libre' || c.state === 'ultimo'));
  return { ...out, otras, coaches: h.coaches.filter((c) => otras.some((o) => o.coachId === c.id)) };
}

/** Una fila suya en una lista de espera (Mis clases y el aviso al abrir la app). */
export type MiFila = {
  entryId: string;
  classId: string;
  /** Día de Cancún. */
  date: string;
  /** "18:00" */
  time: string;
  duration: number;
  coachId: string;
  /** El nombre completo; la pantalla usa `coachViews` del 2c. */
  coachName: string;
  estado: 'esperando' | 'ofrecida';
  /** Solo con `esperando` y la regla `esperaEnsenaLugar` encendida (lectura 12). */
  lugar: number | null;
  oferta: Oferta | null;
};

/**
 * Sus filas en pie, por hora de la clase: las que esperan y las que tienen una oferta que todavía no pasa de su hora,
 * de clases que el estudio no canceló y que no han empezado. Con `soloOfertas`, solo las de oferta (el aviso al abrir
 * la app, lectura 13). No vence nada: una oferta pasada de su hora simplemente no sale (lectura 5).
 */
export async function loadFilas(db: DbOrTx, studentId: string, now: Date, opts: { soloOfertas?: boolean } = {}): Promise<MiFila[]> {
  const enPie = and(eq(waitlistEntry.status, 'ofrecida'), gt(waitlistEntry.offerExpiresAt, now));
  const rows = await db
    .select({
      entryId: waitlistEntry.id,
      position: waitlistEntry.position,
      status: waitlistEntry.status,
      offerExpiresAt: waitlistEntry.offerExpiresAt,
      reformer: reformer.number,
      classId: classSession.id,
      date: classSession.localDate,
      startsAt: classSession.startsAt,
      duration: classSession.durationMinutes,
      coachId: classSession.coachId,
      coachName: teamMember.name,
    })
    .from(waitlistEntry)
    .innerJoin(classSession, eq(classSession.id, waitlistEntry.classId))
    .innerJoin(teamMember, eq(teamMember.id, classSession.coachId))
    .leftJoin(reformer, eq(reformer.id, waitlistEntry.reformerId))
    .where(
      and(
        eq(waitlistEntry.studentId, studentId),
        opts.soloOfertas ? enPie : or(eq(waitlistEntry.status, 'esperando'), enPie),
        eq(classSession.status, 'programada'),
        gt(classSession.startsAt, now),
      ),
    )
    .orderBy(asc(classSession.startsAt));
  if (rows.length === 0) return [];
  const rules = await getBookingRules(db);
  const today = studioDate(now);
  const pkgs = rows.some((r) => r.status === 'ofrecida') ? await loadPackages(db, studentId) : [];
  const out: MiFila[] = [];
  for (const r of rows) {
    const oferta =
      r.status === 'ofrecida' && r.reformer !== null && r.offerExpiresAt ? await ofertaDe(db, studentId, { date: r.date, reformer: r.reformer, expiresAt: r.offerExpiresAt }, pkgs, rules, today) : null;
    out.push({
      entryId: r.entryId,
      classId: r.classId,
      date: r.date,
      time: studioTime(r.startsAt),
      duration: r.duration,
      coachId: r.coachId,
      coachName: r.coachName,
      estado: oferta ? 'ofrecida' : 'esperando',
      lugar: !oferta && rules.esperaEnsenaLugar ? await lugarEnFila(db, r.classId, r.position) : null,
      oferta,
    });
  }
  return out;
}
