import { and, asc, desc, eq, gt, gte, inArray, lte, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Db, DbOrTx } from '@/db';
import { booking, classSession, creditMovement, freezeRequest, studentPackage } from '@/db/schema';
import { loadPackages } from '@/lib/booking/core';
import { enFila, liftPreview, paquetesVigentes, pausedDays, spanDays } from '@/lib/booking/decide';
import { FREEZE_REASONS, effectiveSpan, liftFreeze, requestFreeze, topeAlQuitar, withdrawFreeze, type FreezeReason, type LiftResult } from '@/lib/booking/freeze';
import { getBookingRules } from '@/lib/booking/rules';
import { addDays, isRealDate, studioDate, studioTime } from '@/lib/booking/time';
import { UserFacingError } from '@/lib/errors';
import { isUuid, parseInput } from '@/lib/validation';
import type { ReservaEnPausa } from './pausa';

/** Cómo está la pausa de un paquete, para Mis clases (lectura 12). */
export type Pausa =
  | {
      estado: 'revision';
      requestId: string;
      from: string;
      to: string;
      /** Los días que pidió. */
      dias: number;
      motivo: FreezeReason;
      motivoTexto: string | null;
      /** Cuándo vencería si se acepta hoy (si ya empezó, cuenta desde hoy, como `resolveFreeze`). */
      venceria: string;
      /** Sus clases de esas fechas que siguen reservadas, de cualquiera de sus paquetes: las que regresarían. */
      reservas: ReservaEnPausa[];
    }
  | {
      estado: 'pausa';
      requestId: string;
      from: string;
      to: string;
      vence: string;
      /** El día en que sigue: el siguiente al último de la pausa («Sigue el domingo 6 de diciembre.»). */
      sigue: string;
      /**
       * Cuándo vencería si la quita hoy (`liftPreview`, con el mismo tope que `liftFreeze`: nunca antes de su última
       * clase en pie con ese paquete ni del lugar que le aparta la lista de espera): la ventana de «Quitar la pausa» la
       * dice antes de confirmar y la manda de vuelta al confirmar (`expectedExpiry`).
       */
      venceSiQuita: string;
      /** Las clases de esas fechas que regresaron a su paquete (a cualquiera de sus paquetes). */
      reservas: ReservaEnPausa[];
    }
  /**
   * Ya usó la pausa de este paquete: terminó, la quitó a medias o la quitó entera (H1). Ya no se congela.
   * `quitada`: la quitó antes de que empezara (nunca estuvo congelado; las fechas son las que pidió). Congelar no dice
   * «Este lo congelaste del…» sino «Quitaste su pausa antes de que empezara.» (revisión C10, `usadaTexto`).
   */
  | { estado: 'usada'; requestId: string; from: string; to: string; quitada: boolean }
  | { estado: 'no'; requestId: string; from: string; to: string; nota: string | null };

/** Un paquete vigente, con lo que pinta «Congela tu paquete». */
export type PaqueteCongelable = {
  id: string;
  name: string;
  classes: number | null;
  /** Las clases que le quedan (el saldo de `loadPackages`), para «Te quedan 6 clases · vence el 30 dic». */
  quedan: number;
  startsOn: string;
  expiresOn: string;
  /** Sus pausas aceptadas: el calendario no deja cruzarlas. */
  pauses: { from: string; to: string }[];
  diasUsados: number;
  diasQuedan: number;
  /** Ya usó la pausa de este paquete (H1). `pausaPreview` lo necesita. */
  usada: boolean;
  /** Espera en fila y todavía no empieza (regla 1): no se congela. `pausaPreview` lo necesita. */
  enFila: boolean;
  pausa: Pausa | null;
  /** Por qué no puede pedir una pausa ahora, o null si sí puede. */
  problema: string | null;
  /**
   * Sus clases reservadas que todavía no empiezan, de cualquiera de sus paquetes: las de los días de la pausa regresan
   * al aceptarse (tarea 29). `pausaPreview` se queda con las de esos días.
   */
  reservas: ReservaEnPausa[];
};

const toReserva = (r: { bookingId: string; date: string; startsAt: Date }): ReservaEnPausa => ({ bookingId: r.bookingId, date: r.date, time: studioTime(r.startsAt) });

/**
 * Sus reservas en pie en esas fechas que todavía no empiezan, de cualquiera de sus paquetes: las que regresarían si se
 * acepta (tarea 29: `resolveFreeze` cancela las de esos días con cualquier paquete).
 */
async function siguenReservadas(db: DbOrTx, studentId: string, from: string, to: string, now: Date): Promise<ReservaEnPausa[]> {
  const rows = await db
    .select({ bookingId: booking.id, date: classSession.localDate, startsAt: classSession.startsAt })
    .from(booking)
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .where(
      and(
        eq(booking.studentId, studentId),
        eq(booking.status, 'reservada'),
        eq(classSession.status, 'programada'),
        gte(classSession.localDate, from),
        lte(classSession.localDate, to),
        gt(classSession.startsAt, now),
      ),
    )
    .orderBy(asc(classSession.startsAt));
  return rows.map(toReserva);
}

/**
 * Sus reservas de esas fechas que regresaron por la pausa (su movimiento `pausa`), de cualquiera de sus paquetes (tarea
 * 29). No cuenta las que la pausa pasó al de adelante: esas no regresaron, siguen en pie con otro paquete.
 */
async function regresaron(db: DbOrTx, studentId: string, from: string, to: string): Promise<ReservaEnPausa[]> {
  const rows = await db
    .select({ bookingId: booking.id, date: classSession.localDate, startsAt: classSession.startsAt })
    .from(creditMovement)
    .innerJoin(booking, eq(booking.id, creditMovement.bookingId))
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .where(
      and(
        eq(creditMovement.studentId, studentId),
        eq(creditMovement.reason, 'pausa'),
        eq(creditMovement.packageId, booking.packageId),
        gte(classSession.localDate, from),
        lte(classSession.localDate, to),
      ),
    )
    .orderBy(asc(classSession.startsAt));
  return rows.map(toReserva);
}

/** El estado de la pausa de cada paquete de la alumna, a la hora `now`. */
export async function loadPausas(db: DbOrTx, studentId: string, now: Date): Promise<Map<string, Pausa>> {
  const today = studioDate(now);
  const rows = await db
    .select({
      id: freezeRequest.id,
      packageId: freezeRequest.packageId,
      from: freezeRequest.fromDate,
      to: freezeRequest.toDate,
      reason: freezeRequest.reason,
      reasonNote: freezeRequest.reasonNote,
      status: freezeRequest.status,
      note: freezeRequest.teamNote,
      seenAt: freezeRequest.seenAt,
      expiresOn: studentPackage.expiresOn,
    })
    .from(freezeRequest)
    .innerJoin(studentPackage, eq(studentPackage.id, freezeRequest.packageId))
    .where(eq(freezeRequest.studentId, studentId))
    .orderBy(desc(freezeRequest.createdAt));
  const out = new Map<string, Pausa>();
  for (const packageId of new Set(rows.map((r) => r.packageId))) {
    const mine = rows.filter((r) => r.packageId === packageId);
    const rev = mine.find((r) => r.status === 'en_revision');
    if (rev) {
      // Lo que pasaría si se acepta hoy: si ya empezó, cuenta desde hoy (`effectiveSpan`, lo mismo que `resolveFreeze`).
      const ef = effectiveSpan({ fromDate: rev.from, toDate: rev.to }, today);
      const venceria = ef.from <= ef.to ? addDays(rev.expiresOn, spanDays(ef.from, ef.to)) : rev.expiresOn;
      out.set(packageId, {
        estado: 'revision',
        requestId: rev.id,
        from: rev.from,
        to: rev.to,
        dias: spanDays(rev.from, rev.to),
        motivo: rev.reason as FreezeReason,
        motivoTexto: rev.reasonNote,
        venceria,
        reservas: await siguenReservadas(db, studentId, rev.from, rev.to, now),
      });
      continue;
    }
    const enPausa = mine.filter((r) => r.status === 'aceptada' && r.to >= today).sort((a, b) => a.from.localeCompare(b.from))[0];
    if (enPausa) {
      out.set(packageId, {
        estado: 'pausa',
        requestId: enPausa.id,
        from: enPausa.from,
        to: enPausa.to,
        vence: enPausa.expiresOn,
        sigue: addDays(enPausa.to, 1),
        venceSiQuita: liftPreview({ expiresOn: enPausa.expiresOn }, { from: enPausa.from, to: enPausa.to }, today, await topeAlQuitar(db, studentId, packageId, now)).newExpiry,
        reservas: await regresaron(db, studentId, enPausa.from, enPausa.to),
      });
      continue;
    }
    // Ya la usó (H1): la aceptada más nueva que ya terminó o que quitó. Va antes de «No se pudo»: con la pausa usada ya no pide otra.
    const usada = mine.find((r) => r.status === 'aceptada' || r.status === 'quitada');
    if (usada) {
      out.set(packageId, { estado: 'usada', requestId: usada.id, from: usada.from, to: usada.to, quitada: usada.status === 'quitada' });
      continue;
    }
    // La más nueva que no retiró ella: si no se aceptó y no ha tocado «Entendido», sigue a la vista.
    const ultima = mine.find((r) => r.status !== 'retirada');
    if (ultima?.status === 'no_aceptada' && !ultima.seenAt) out.set(packageId, { estado: 'no', requestId: ultima.id, from: ultima.from, to: ultima.to, nota: ultima.note });
  }
  return out;
}

/** «Congela tu paquete»: cada paquete vigente, en el orden de `paquetesVigentes` (primero los que sirven hoy; luego la regla 1), el mismo de Mis clases. */
export async function loadCongelar(db: DbOrTx, studentId: string, now: Date): Promise<PaqueteCongelable[]> {
  const rules = await getBookingRules(db);
  const today = studioDate(now);
  const pkgs = paquetesVigentes(await loadPackages(db, studentId), today);
  if (pkgs.length === 0) return [];
  const names = await db
    .select({ id: studentPackage.id, name: studentPackage.name })
    .from(studentPackage)
    .where(
      inArray(
        studentPackage.id,
        pkgs.map((p) => p.id),
      ),
    );
  const pausas = await loadPausas(db, studentId, now);
  const reservas = await db
    .select({ bookingId: booking.id, date: classSession.localDate, startsAt: classSession.startsAt })
    .from(booking)
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .where(and(eq(booking.studentId, studentId), eq(booking.status, 'reservada'), eq(classSession.status, 'programada'), gt(classSession.startsAt, now)))
    .orderBy(asc(classSession.startsAt));
  return pkgs.map((p) => {
    const diasUsados = pausedDays(p);
    const pausa = pausas.get(p.id) ?? null;
    const usada = pausa?.estado === 'pausa' || pausa?.estado === 'usada';
    // Una por paquete (H1): con la suya usada ya no le quedan días.
    const diasQuedan = usada ? 0 : rules.pausaDiasMax;
    const fila = enFila(p, today);
    const problema =
      pausa?.estado === 'revision'
        ? 'Ya tienes una solicitud en revisión.'
        : usada
          ? 'Ya usaste la pausa de este paquete.'
          : fila
            ? 'Tu paquete todavía no empieza: lo puedes congelar cuando empiece.'
            : null;
    return {
      id: p.id,
      name: names.find((n) => n.id === p.id)?.name ?? '',
      classes: p.classes,
      quedan: p.balance,
      startsOn: p.startsOn,
      expiresOn: p.expiresOn,
      pauses: p.pauses,
      diasUsados,
      diasQuedan,
      usada,
      enFila: fila,
      pausa,
      problema,
      reservas: reservas.map((r) => ({ bookingId: r.bookingId, date: r.date, time: studioTime(r.startsAt) })),
    };
  });
}

const pedirSchema = z.object({
  packageId: z.string({ error: 'Elige tu paquete.' }).min(1, 'Elige tu paquete.'),
  fromDate: z.string({ error: 'Elige tus fechas.' }),
  toDate: z.string({ error: 'Elige tus fechas.' }),
  reason: z.enum(FREEZE_REASONS, { error: 'Elige un motivo.' }),
  // Si falta o sobra, lo dice `requestFreeze` (lectura 16).
  reasonNote: z.string({ error: 'Cuéntanos en pocas palabras por qué.' }).nullish(),
});
const requestSchema = z.object({ requestId: z.string({ error: 'No encontramos esa solicitud.' }) });
/** `expectedExpiry`: la fecha que le dijo la ventana (`venceSiQuita`). */
const quitarSchema = requestSchema.extend({
  expectedExpiry: z.string({ error: 'No encontramos esa solicitud.' }).refine(isRealDate, { error: 'No encontramos esa solicitud.' }).optional(),
});

/** «Enviar solicitud». Las reglas son las del 2a (`requestFreeze`). */
export async function pedirPausa(db: Db, studentId: string, raw: unknown, now: Date) {
  const input = parseInput(pedirSchema, raw);
  return requestFreeze(db, { kind: 'alumna', id: studentId }, { studentId, ...input }, now);
}

/** «Retirar solicitud», mientras sigue en revisión. */
export async function retirarPausa(db: Db, studentId: string, raw: unknown, now: Date): Promise<void> {
  const { requestId } = parseInput(requestSchema, raw);
  await withdrawFreeze(db, { kind: 'alumna', id: studentId }, { studentId, requestId }, now);
}

/**
 * «Entendido» en «No se pudo»: deja de salir en Mis clases. Tocarlo otra vez no falla y no cambia nada:
 * se queda la hora de la primera vez.
 */
export async function entendidoPausa(db: DbOrTx, studentId: string, raw: unknown, now: Date): Promise<void> {
  const { requestId } = parseInput(requestSchema, raw);
  const rows = isUuid(requestId)
    ? await db
        .update(freezeRequest)
        .set({ seenAt: sql`coalesce(${freezeRequest.seenAt}, ${now.toISOString()}::timestamptz)` })
        .where(and(eq(freezeRequest.id, requestId), eq(freezeRequest.studentId, studentId), eq(freezeRequest.status, 'no_aceptada')))
        .returning({ id: freezeRequest.id })
    : [];
  if (rows.length === 0) throw new UserFacingError('No encontramos esa solicitud.');
}

/**
 * «Quitar la pausa» (regla 8): las reglas son las de `liftFreeze`. Devuelve el vencimiento nuevo para el aviso, o
 * `fecha_cambio` con la fecha nueva si ya no es la que le dijo la ventana (`expectedExpiry`; entonces no se quitó).
 */
export async function quitarPausa(db: Db, studentId: string, raw: unknown, now: Date): Promise<LiftResult> {
  const { requestId, expectedExpiry } = parseInput(quitarSchema, raw);
  return liftFreeze(db, { kind: 'alumna', id: studentId }, { studentId, requestId, expectedExpiry }, now);
}
