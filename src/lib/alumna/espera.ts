import { and, asc, desc, eq, gt, gte, inArray, lt, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Db, DbOrTx } from '@/db';
import { booking, classSession, reformer, studentNotification, teamMember, waitlistEntry } from '@/db/schema';
import { assertBookable } from '@/lib/booking/book';
import { NoCreditError, availablePackage, loadPackages, takenReformers, usedThatDay, type ClassRow } from '@/lib/booking/core';
import { miLugarEnPago, type MiLugarEnPago } from '@/lib/compra/lugar';
import { modoEspera, pickPackage, type PackageView } from '@/lib/booking/decide';
import { diasAbiertos } from '@/lib/booking/dias-abiertos';
import { tiempoKey } from '@/lib/booking/notices';
import { settleDueOffers } from '@/lib/booking/offers';
import { getBookingRules, type BookingRules } from '@/lib/booking/rules';
import { studioDate, studioTime, timeLabel } from '@/lib/booking/time';
import { NOT_IN_LIST, NotInListError, SIN_CLASE_PARA_ANOTARSE, TODAVIA_HAY_LUGAR, acceptOffer, joinWaitlist, leaveWaitlist } from '@/lib/booking/waitlist';
import { UserFacingError } from '@/lib/errors';
import type { PhotoStorage } from '@/lib/photos/storage';
import { isUuid, parseInput } from '@/lib/validation';
import { CLASE_PARA_ALUMNA, creditFor } from './clase';
import { SIN_CLASE_AL_TOMAR, YA_TOMADO, duracionTexto } from './espera-textos';
import { coachViews, dayParts, loadHorario, type ClassView, type CoachView, type DayParts } from './horario';
import { errorSummary } from './safe-log';
import { clasesQuedan } from './saldo';

/*
 * La lista de espera, como la pintan las pantallas de la alumna (spec 2A, regla 7 y sección 5, «Lista de espera»).
 * Lo que decide (anotarse, ofrecer por turnos o avisar a todas, vencer, tomar, soltar) es del módulo de reglas:
 * `src/lib/booking/waitlist.ts` y `offers.ts`. Aquí se lee y se traduce. Como `horario.ts`, lo que sale de aquí se
 * puede mandar al navegador: las horas van como texto (ISO), sin fechas de JavaScript.
 */

const OPEN = ['esperando', 'ofrecida'];

/** Lecturas 7 y 14: viven en `espera-textos.ts` porque las usa el navegador. */
export { SIN_CLASE_AL_TOMAR, YA_TOMADO };

/** Una oferta en pie: el reformer apartado, hasta cuándo y qué pasa con su saldo si lo toma. */
export type Oferta = {
  reformer: number;
  /** Hasta cuándo, en ISO. El reloj cuenta con esto y con la hora del servidor (lectura 8), no con la del aparato. */
  expiresAt: string;
  /** «9:30 AM», solo la hora: el artículo («las», «la 1:00») lo pone quien pinta (`laOLasEtiqueta` de `alumna/fechas.ts`), fuera de las negritas. */
  hasta: string;
  /** «Usas 1 clase de tu paquete y te quedan 6» (`ofertaUsa`). */
  usa: string;
  /** Ya no tiene clase para ese día: «Tomar mi lugar» sale apagado y `usa` dice por qué (G17). */
  sinClase: boolean;
  /** Con `sinClase`, si la frase lleva «Ver paquetes» (como Elegir lugar). */
  paquetes: boolean;
  /** Los segundos que se le dieron a esta oferta (`offerExpiresAt − offeredAt`): el aro del reloj es la parte que queda (C8). */
  totalSeg: number;
};

/**
 * Lo que pasa con su saldo si toma el lugar, y si ya no tiene clase para ese día (G17). El paquete sale de la misma
 * regla que usa `acceptOffer` (`pickPackage`, reglas 1 y 2) y lo que le queda se cuenta como el saldo (`clasesQuedan`).
 * Sin clase, la frase de Elegir lugar (`creditFor`): si toca «Tomar mi lugar», el lugar pasa a la siguiente (lectura 14).
 */
export function ofertaCosto(pkgs: PackageView[], date: string, used: Record<string, number>, rules: Pick<BookingRules, 'ilimitadoPorDia'>, today: string): { usa: string; sinClase: boolean; paquetes: boolean } {
  const credit = creditFor(pkgs, date, used, rules, today);
  if (credit.kind === 'sin') return { usa: credit.text, sinClase: true, paquetes: credit.paquetes };
  if (pickPackage(pkgs, date, used, rules)?.classes === null) return { usa: 'Va con tu Ilimitado', sinClase: false, paquetes: false };
  const left = clasesQuedan(pkgs, today) - 1;
  if (left <= 0) return { usa: 'Usas tu última clase', sinClase: false, paquetes: false };
  return { usa: `Usas 1 clase de tu paquete y te ${left === 1 ? 'queda 1' : `quedan ${left}`}`, sinClase: false, paquetes: false };
}

/** «Usas 1 clase de tu paquete y te quedan 6» (línea de dirección). */
export function ofertaUsa(pkgs: PackageView[], date: string, used: Record<string, number>, rules: Pick<BookingRules, 'ilimitadoPorDia'>, today: string): string {
  return ofertaCosto(pkgs, date, used, rules, today).usa;
}

/** Su lugar en la fila: 1 más las que llegaron antes y siguen en ella, esperando o con oferta (lectura 12). */
export async function lugarEnFila(db: DbOrTx, classId: string, position: number): Promise<number> {
  const [r] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(waitlistEntry)
    .where(and(eq(waitlistEntry.classId, classId), inArray(waitlistEntry.status, OPEN), lt(waitlistEntry.position, position)));
  return r.n + 1;
}

async function ofertaDe(db: DbOrTx, studentId: string, p: { date: string; reformer: number; expiresAt: Date; offeredAt: Date | null }, pkgs: PackageView[], rules: BookingRules, today: string): Promise<Oferta> {
  return {
    reformer: p.reformer,
    expiresAt: p.expiresAt.toISOString(),
    hasta: timeLabel(studioTime(p.expiresAt)),
    ...ofertaCosto(pkgs, p.date, await usedThatDay(db, studentId, p.date, rules), rules, today),
    // `offerFreePlaces` escribe las dos horas juntas; sin `offeredAt` (no debería pasar), la regla de hoy.
    totalSeg: p.offeredAt ? Math.round((p.expiresAt.getTime() - p.offeredAt.getTime()) / 1000) : rules.esperaMinutosOferta * 60,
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
 * ¿Reservó esta clase desde que se le acabó el tiempo? Pudo reservar el lugar para todas y cancelarlo: entonces ya
 * no es «Se acabó el tiempo», es una clase llena más (pendiente de la revisión del servidor). Las reservas de antes de
 * esa fila no cuentan (C2). `insertBooking` guarda `createdAt` con el `now` de la operación; va con «desde» (`gte`)
 * porque `book` puede vencer la oferta y reservar en la misma operación, con la misma hora. Una reserva suya entre
 * anotarse y el vencimiento no llega aquí: cierra la fila como `aceptada` (`closeOwnEntries`).
 */
async function reservoDespues(db: DbOrTx, classId: string, studentId: string, desde: Date): Promise<boolean> {
  const [b] = await db
    .select({ id: booking.id })
    .from(booking)
    .where(and(eq(booking.classId, classId), eq(booking.studentId, studentId), gte(booking.createdAt, desde)))
    .limit(1);
  return !!b;
}

/**
 * Por qué no se puede anotar (o anotar otra vez), con los textos y en el orden de `joinWaitlist`; null si puede.
 * «Ya tienes lugar» y «ya estás en la lista» no se revisan aquí: la página resuelve antes esos casos (lectura 9)
 * y `joinWaitlist` los frena igual. Se puede hasta que empieza la clase (lectura 18).
 */
/**
 * Si lo único que le impide ese día es la pausa de su paquete: la frase de Elegir lugar (`creditFor`), «Tu paquete está
 * en pausa y sigue el…». Si no, null y se dice lo de siempre (duda 2 de Fable y revisión del 2026-12-04).
 */
async function fraseDePausa(db: DbOrTx, studentId: string, date: string, rules: BookingRules, now: Date): Promise<string | null> {
  const credit = creditFor(await loadPackages(db, studentId), date, await usedThatDay(db, studentId, date, rules), rules, studioDate(now));
  return credit.kind === 'sin' && credit.reason === 'pausa' ? credit.frase : null;
}

async function porQueNoSeAnota(db: DbOrTx, cls: Pick<ClassRow, 'id' | 'localDate' | 'status' | 'startsAt' | 'durationMinutes' | 'abiertaSolaAt'>, studentId: string, rules: BookingRules, now: Date): Promise<string | null> {
  try {
    assertBookable(cls, now, rules, await diasAbiertos(db, cls.localDate));
  } catch (err) {
    if (err instanceof UserFacingError) return err.message;
    throw err;
  }
  const inUse = await db.select({ id: reformer.id }).from(reformer).where(eq(reformer.inUse, true));
  const taken = (await takenReformers(db, [cls.id], { now })).get(cls.id)!;
  if (inUse.some((r) => !taken.has(r.id))) return TODAVIA_HAY_LUGAR;
  if (!(await availablePackage(db, studentId, cls.localDate, rules))) return (await fraseDePausa(db, studentId, cls.localDate, rules, now)) ?? SIN_CLASE_PARA_ANOTARSE;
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
  /** Con `nada` y `tiempo`: las clases de ese día que sí tienen lugar (lectura 10), con sus coaches (vacías si esta clase tiene lugar: la página abre Elegir lugar). */
  otras: ClassView[];
  coaches: CoachView[];
  /** «Tendrás 30 minutos para tomar el lugar» (regla `esperaMinutosOferta`). */
  minutosOferta: number;
  /** Los mismos minutos como frase: «30 minutos», «2 horas» (G21). */
  tiempoOferta: string;
  /** La hora del servidor al leer, en ISO (lectura 8). */
  ahora: string;
  /** Su lugar apartado mientras paga en línea en esta clase (como `ClassView.pagando`); solo está si hay. */
  pagando?: MiLugarEnPago;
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
  const [cls] = await db.select(CLASE_PARA_ALUMNA).from(classSession).where(eq(classSession.id, classId));
  if (!cls) return null;
  const rules = await getBookingRules(db);
  const mio = await miLugarEnPago(db, studentId);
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
    tiempoOferta: duracionTexto(rules.esperaMinutosOferta),
    ahora: now.toISOString(),
    ...(mio?.classId === cls.id ? { pagando: mio.lugar } : {}),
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
    const oferta = await ofertaDe(db, studentId, { date: cls.localDate, reformer: r.number, expiresAt: last.offerExpiresAt, offeredAt: last.offeredAt }, await loadPackages(db, studentId), rules, studioDate(now));
    return { ...base, estado: 'ofrecida', entryId: last.id, oferta };
  }

  let out = base;
  // Una oferta que sigue «ofrecida» aquí ya pasó de su hora (no se pudo vencer arriba): para ella, se acabó el tiempo.
  if (last && (last.status === 'ofrecida' || (last.status === 'vencida' && (await tuvoTiempoAcabado(db, studentId, last.id)) && !(await reservoDespues(db, cls.id, studentId, last.updatedAt))))) {
    out = { ...base, estado: 'tiempo', entryId: last.id };
  }
  out.noPuedeAnotarse = await porQueNoSeAnota(db, cls, studentId, rules, now);
  // Con lugar libre la página abre Elegir lugar: no hacen falta «otras» (es el camino que más se usa).
  if (out.noPuedeAnotarse === TODAVIA_HAY_LUGAR) return out;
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
      offeredAt: waitlistEntry.offeredAt,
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
      r.status === 'ofrecida' && r.reformer !== null && r.offerExpiresAt ? await ofertaDe(db, studentId, { date: r.date, reformer: r.reformer, expiresAt: r.offerExpiresAt, offeredAt: r.offeredAt }, pkgs, rules, today) : null;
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

/** Un lugar liberado en pie, como lo pinta la ventana «Se liberó tu lugar» y el renglón de arriba del horario. */
export type OfertaVista = {
  entryId: string;
  classId: string;
  date: string;
  /** "18:00" */
  time: string;
  duration: number;
  day: DayParts;
  coach: CoachView;
  oferta: Oferta;
};

/**
 * Sus lugares liberados en pie, para el aviso al abrir la app (lectura 13) y el renglón de Reservar: primero el que vence
 * antes (G10). Con su día y su coach (nombre corto y foto). No vence nada (lectura 5).
 */
export async function loadOfertasAviso(db: DbOrTx, studentId: string, now: Date, opts: { storage?: Pick<PhotoStorage, 'url'> } = {}): Promise<OfertaVista[]> {
  const filas = await loadFilas(db, studentId, now, { soloOfertas: true });
  if (filas.length === 0) return [];
  const coaches = new Map((await coachViews(db, filas.map((f) => f.coachId), opts.storage)).map((c) => [c.id, c]));
  const today = studioDate(now);
  const out: OfertaVista[] = [];
  for (const f of filas) {
    const coach = coaches.get(f.coachId);
    if (!f.oferta || !coach) continue;
    out.push({ entryId: f.entryId, classId: f.classId, date: f.date, time: f.time, duration: f.duration, day: dayParts(f.date, today), coach, oferta: f.oferta });
  }
  return out.sort((a, b) => a.oferta.expiresAt.localeCompare(b.oferta.expiresAt));
}

// Todo con su mensaje en español: lo que diga zod le llega a la alumna tal cual (`parseInput`).
const ELIGE_CLASE = 'Elige una clase.';
const anotarmeSchema = z.object({ classId: z.string({ error: ELIGE_CLASE }).min(1, ELIGE_CLASE) }, { error: ELIGE_CLASE });
const filaSchema = z.object({ entryId: z.string({ error: NOT_IN_LIST }).min(1, NOT_IN_LIST) }, { error: NOT_IN_LIST });

/**
 * Anotarse en la lista de una clase llena, siempre por la alumna de la sesión. No cuesta (lectura 1) y se puede hasta
 * que empieza la clase (lectura 18). Sin clase porque ese día su paquete está en pausa (con la página abierta de antes),
 * la frase de la pausa, como al reservar (`reservar.ts`), en vez de la de siempre.
 */
export async function anotarme(db: Db, studentId: string, raw: unknown, now: Date): Promise<{ entryId: string }> {
  const { classId } = parseInput(anotarmeSchema, raw);
  try {
    return await joinWaitlist(db, { kind: 'alumna', id: studentId }, { studentId, classId }, now);
  } catch (err) {
    if (!(err instanceof NoCreditError)) throw err;
    const [cls] = await db.select({ date: classSession.localDate }).from(classSession).where(eq(classSession.id, classId));
    const frase = cls ? await fraseDePausa(db, studentId, cls.date, await getBookingRules(db), now) : null;
    throw frase ? new NoCreditError(frase) : err;
  }
}

export type AnotarseResult = { kind: 'anotada'; entryId: string } | { kind: 'hay_lugar' };

/**
 * «Anotarme en la lista de espera» y «Anotarme otra vez», desde la app. Si la clase ya tiene lugar (nadie más esperaba
 * y el que se soltó quedó libre), no es error: la pantalla la lleva a Elegir lugar (lectura 25).
 */
export async function anotarseResultado(db: Db, studentId: string, raw: unknown, now: Date): Promise<AnotarseResult> {
  try {
    const { entryId } = await anotarme(db, studentId, raw, now);
    return { kind: 'anotada', entryId };
  } catch (err) {
    if (err instanceof UserFacingError && err.message === TODAVIA_HAY_LUGAR) return { kind: 'hay_lugar' };
    throw err;
  }
}

/** Su reserva en pie en la clase de esa fila, si la fila ya se cerró porque tomó el lugar (o reservó por su cuenta). */
async function reservaDeLaFila(db: DbOrTx, entryId: string, studentId: string): Promise<{ classId: string; reformerNumber: number } | null> {
  if (!isUuid(entryId)) return null;
  const [row] = await db
    .select({ classId: booking.classId, reformerNumber: reformer.number })
    .from(waitlistEntry)
    .innerJoin(booking, and(eq(booking.classId, waitlistEntry.classId), eq(booking.studentId, waitlistEntry.studentId)))
    .innerJoin(reformer, eq(reformer.id, booking.reformerId))
    .where(and(eq(waitlistEntry.id, entryId), eq(waitlistEntry.studentId, studentId), eq(waitlistEntry.status, 'aceptada'), eq(booking.status, 'reservada')));
  return row ?? null;
}

export type SalirResult =
  /** Salió de la lista, o ya no estaba (tocó dos veces, se le acabó el tiempo, o la fila no es suya). */
  | { kind: 'fuera' }
  /** Ya había tomado ese lugar (en otro aparato, o reservó la clase): su reserva sigue en pie. La pantalla dice `YA_TOMADO`. */
  | { kind: 'ya_tomado'; classId: string; reformerNumber: number };

/**
 * «Salir de la lista» y «No lo quiero»: sale de la fila y, si tenía un lugar apartado, pasa de una vez
 * a la siguiente (lectura 2). Si ya no estaba, no es error (lectura 7), salvo que ya tomó ese lugar: entonces no se
 * suelta nada y se le dice, para que no deje de ir creyendo que lo soltó.
 */
export async function salirDeLista(db: Db, studentId: string, raw: unknown, now: Date): Promise<SalirResult> {
  const { entryId } = parseInput(filaSchema, raw);
  try {
    await leaveWaitlist(db, { kind: 'alumna', id: studentId }, { studentId, entryId }, now);
    return { kind: 'fuera' };
  } catch (err) {
    if (!(err instanceof NotInListError)) throw err;
    const ya = await reservaDeLaFila(db, entryId, studentId);
    return ya ? { kind: 'ya_tomado', ...ya } : { kind: 'fuera' };
  }
}

export type TomarResult =
  /** Tomó el lugar: aquí se descontó la clase. La pantalla lleva a la reserva hecha. */
  | { kind: 'hecha'; classId: string; reformerNumber: number }
  /** Ya no se pudo tomar (se acabó el tiempo, o la clase se canceló o empezó): no se descontó nada. La pantalla se vuelve a pintar (lectura 19). */
  | { kind: 'tiempo' }
  /** Ya no tenía clase para ese día: no se descontó nada y el lugar pasó a la siguiente. */
  | { kind: 'sin_clase'; text: string }
  /** El estudio sacó de uso el reformer apartado y no queda otro: no se descontó nada y vuelve a esperar con su turno (G18). */
  | { kind: 'fuera_de_uso' };

/**
 * «Tomar mi lugar», siempre por la alumna de la sesión. La clase se descuenta dentro de `acceptOffer` (2a), con la
 * clase y la alumna bloqueadas: una sola vez aunque toque dos veces o en dos aparatos (lectura 6). La segunda vez el
 * 2a contesta «ya no estás en esa lista» (su fila ya está «aceptada»): si tiene su reserva en esa clase, es lo mismo
 * que la primera, «hecha».
 */
export async function tomarLugar(db: Db, studentId: string, raw: unknown, now: Date): Promise<TomarResult> {
  const { entryId } = parseInput(filaSchema, raw);
  try {
    const r = await acceptOffer(db, { kind: 'alumna', id: studentId }, { studentId, entryId }, now);
    if (!r.ok) {
      if (r.reason === 'sin_clase') return { kind: 'sin_clase', text: SIN_CLASE_AL_TOMAR };
      if (r.reason === 'sin_lugar') return { kind: 'fuera_de_uso' };
      return { kind: 'tiempo' };
    }
    const [b] = await db.select({ classId: booking.classId }).from(booking).where(eq(booking.id, r.booking.bookingId));
    return { kind: 'hecha', classId: b.classId, reformerNumber: r.booking.reformerNumber };
  } catch (err) {
    if (!(err instanceof NotInListError)) throw err;
    const ya = await reservaDeLaFila(db, entryId, studentId);
    if (ya) return { kind: 'hecha', ...ya };
    throw err;
  }
}
