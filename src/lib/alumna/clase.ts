import { and, asc, eq, inArray } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { booking, classSession, reformer } from '@/db/schema';
import { assertBookable } from '@/lib/booking/book';
import { HOLDING, loadPackages, reformerUse, takenReformers, usedThatDay } from '@/lib/booking/core';
import { coversDate, pickPackage, suggestReformer, type PackageView } from '@/lib/booking/decide';
import { getBookingRules, type BookingRules } from '@/lib/booking/rules';
import { studioDate, studioTime } from '@/lib/booking/time';
import { UserFacingError } from '@/lib/errors';
import type { PhotoStorage } from '@/lib/photos/storage';
import { isUuid } from '@/lib/validation';
import { coachViews, dayParts, type CoachView, type DayParts } from './horario';

/*
 * Lo que pinta Elegir lugar (spec 2A, sección 5; lecturas 9, 10 y 11 del plan del 2c). Solo lee: lo que decide
 * sale del módulo de reglas del 2a (reglas 1, 2, 3 y 11) y la cuenta de lugares es `takenReformers`, la misma
 * del horario y de reservar. Todo lo que sale de aquí se puede mandar al navegador.
 */

export type Seat = { id: string; number: number; free: boolean };
export type NoCreditReason = 'nunca' | 'terminado' | 'vence_antes' | 'empieza_despues' | 'pausa' | 'ilimitado_dia';
export type Credit =
  /** Puede reservar. `line` va abajo del botón: «Usa 1 de tus 8 clases». */
  | { kind: 'ok'; line: string }
  /** No tiene clase para esa fecha (lectura 9). `paquetes`: si trae «Ver paquetes». */
  | { kind: 'sin'; reason: NoCreditReason; text: string; paquetes: boolean };

/** Lo que pinta Elegir lugar. */
export type Clase = {
  id: string;
  date: string;
  time: string;
  duration: number;
  day: DayParts;
  coach: CoachView;
  /** Por qué ya no se puede reservar (lectura 11), o null. */
  closed: string | null;
  /** Su reformer, si ya tiene lugar. */
  mine: number | null;
  seats: Seat[];
  /** El reformer que abre elegido (regla 11, lectura 10), o null si no queda ninguno libre. */
  suggestedId: string | null;
  credit: Credit;
  /** «Llega 10 minutos antes. Cancela sin costo hasta 6 horas antes.» (de las reglas). */
  nota: string;
};

const NO_CREDIT: Record<NoCreditReason, string> = {
  nunca: 'Todavía no tienes clases.',
  terminado: 'Ya no te quedan clases.',
  vence_antes: 'Tu paquete vence antes de esta clase.',
  empieza_despues: 'Tu paquete empieza después de esta clase.',
  pausa: 'Ese día tu paquete está en pausa.',
  ilimitado_dia: 'Con tu Ilimitado es una clase por día.',
};

const inPause = (p: Pick<PackageView, 'pauses'>, date: string) => p.pauses.some((x) => x.from <= date && date <= x.to);

/**
 * ¿Tiene clase para esa fecha? Con qué paquete (reglas 1 y 2 del 2a, `pickPackage`), o por qué no (lectura 9).
 * `used` es `usedThatDay` de esa fecha; `today`, el día de Cancún de hoy.
 *
 * «Ya no te quedan clases» (`terminado`) sale justo cuando el saldo dice «Tu paquete se terminó» (`saldoResumen`):
 * tuvo paquete y hoy ninguno sigue vigente (`expiresOn >= hoy`) con clases o Ilimitado. Si le queda uno así y aun así
 * no le sirve para esta fecha, se dice por qué: el Ilimitado ya tiene clase ese día, está en pausa, vence antes o
 * empieza después.
 */
export function creditFor(pkgs: PackageView[], date: string, used: Record<string, number>, rules: Pick<BookingRules, 'ilimitadoPorDia'>, today: string): Credit {
  const pkg = pickPackage(pkgs, date, used, rules);
  if (pkg) return { kind: 'ok', line: pkg.classes === null ? 'Va con tu Ilimitado' : pkg.balance === 1 ? 'Usa tu última clase' : `Usa 1 de tus ${pkg.balance} clases` };
  // Lo mismo que el saldo cuenta como vigente con clases.
  const live = pkgs.filter((p) => p.expiresOn >= today && (p.classes === null || p.balance > 0));
  let reason: NoCreditReason;
  if (pkgs.length === 0) reason = 'nunca';
  else if (live.length === 0) reason = 'terminado';
  else if (live.some((p) => p.classes === null && coversDate(p, date))) reason = 'ilimitado_dia';
  else if (live.some((p) => p.startsOn <= date && date <= p.expiresOn && inPause(p, date))) reason = 'pausa';
  else if (live.some((p) => p.expiresOn < date)) reason = 'vence_antes';
  else reason = 'empieza_despues';
  return { kind: 'sin', reason, text: NO_CREDIT[reason], paquetes: reason !== 'pausa' && reason !== 'ilimitado_dia' };
}

/** Elegir lugar de una clase, para esa alumna. null si la clase no existe. */
export async function loadClase(db: DbOrTx, classId: string, studentId: string, now: Date, opts: { storage?: Pick<PhotoStorage, 'url'> } = {}): Promise<Clase | null> {
  if (!isUuid(classId)) return null;
  const [cls] = await db.select().from(classSession).where(eq(classSession.id, classId));
  if (!cls) return null;
  const rules = await getBookingRules(db);
  const today = studioDate(now);

  const all = await db.select({ id: reformer.id, number: reformer.number }).from(reformer).where(eq(reformer.inUse, true)).orderBy(asc(reformer.number));
  // La misma cuenta que el horario y que reservar (tarea 3); con `now`, una oferta vencida ya no aparta.
  const taken = (await takenReformers(db, [cls.id], { now })).get(cls.id)!;
  const seats = all.map((r) => ({ id: r.id, number: r.number, free: !taken.has(r.id) }));
  const free = seats.filter((s) => s.free);
  const suggested = free.length > 0 ? suggestReformer(free.map((s) => s.number), await reformerUse(db, studentId), all.map((r) => r.number)) : null;

  const [mine] = await db
    .select({ number: reformer.number })
    .from(booking)
    .innerJoin(reformer, eq(reformer.id, booking.reformerId))
    .where(and(eq(booking.classId, cls.id), eq(booking.studentId, studentId), inArray(booking.status, HOLDING)));

  let closed: string | null = null;
  try {
    assertBookable(cls, now, rules);
  } catch (err) {
    if (!(err instanceof UserFacingError)) throw err;
    closed = err.message;
  }
  if (!closed && mine) closed = 'Ya tienes lugar en esta clase.';
  // El 2e cambia esto por «Esta clase está llena» con la lista de espera.
  if (!closed && free.length === 0) closed = 'Esta clase está llena.';

  const [coach] = await coachViews(db, [cls.coachId], opts.storage);
  return {
    id: cls.id,
    date: cls.localDate,
    time: studioTime(cls.startsAt),
    duration: cls.durationMinutes,
    day: dayParts(cls.localDate, today),
    coach,
    closed,
    mine: mine?.number ?? null,
    seats,
    suggestedId: seats.find((s) => s.number === suggested)?.id ?? null,
    credit: creditFor(await loadPackages(db, studentId), cls.localDate, await usedThatDay(db, studentId, cls.localDate), rules, today),
    nota: `Llega ${rules.llegaMinutosAntes} minutos antes. Cancela sin costo hasta ${rules.cancelarHoras} horas antes.`,
  };
}
