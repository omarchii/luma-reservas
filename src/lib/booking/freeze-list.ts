import { and, asc, eq, gt, gte, inArray, lte, sql } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { booking, classSession, freezeRequest, student, studentPackage } from '@/db/schema';
import { acceptProblem, pausedDays, spanDays } from './decide';
import { effectiveSpan, type FreezeReason } from './freeze';
import { getBookingRules } from './rules';
import { addDays, studioDate } from './time';

export const FREEZE_STATUSES = ['en_revision', 'aceptada', 'no_aceptada', 'retirada', 'quitada'] as const;
export type FreezeStatus = (typeof FREEZE_STATUSES)[number];

/**
 * Una solicitud de pausa como la necesita el panel para contestarla (2B). No lee la salud de la alumna; el motivo y su
 * texto pueden traer algo de salud: el panel no los escribe en la bitácora ni en el registro.
 */
export type FreezeForTeam = {
  id: string;
  status: FreezeStatus;
  reason: FreezeReason;
  /**
   * Con «Otro», lo que escribió (lectura 16); si no, null. Solo en las que esperan respuesta: en el historial va en null,
   * para todas las que contestan pausas (puede traer algo de salud; decisión del usuario, 2026-12-06, casos de Fable del
   * panel, 4). El tipo de motivo (`reason`) sí sale siempre.
   */
  reasonNote: string | null;
  createdAt: Date;
  student: { id: string; name: string; lastName: string; phone: string | null };
  package: { id: string; name: string; startsOn: string; expiresOn: string };
  /** Las fechas que pidió. */
  from: string;
  to: string;
  dias: number;
  /** Días de pausa ya aceptados en ese paquete, y los que le quedan: 0 si ya usó su pausa (una por paquete, H1). */
  diasUsados: number;
  diasQuedan: number;
  teamNote: string | null;
  decidedAt: Date | null;
  /**
   * Lo que pasaría si se acepta ahora (`resolveFreeze`): si ya empezó, cuenta desde hoy; cuántas reservas suyas de esos
   * días regresan, de cualquiera de sus paquetes (tarea 29; las mismas que cancela `resolveFreeze`). null si ya no está
   * en revisión o si ya no se puede aceptar (`noSePuede`).
   */
  alAceptar: { from: string; to: string; dias: number; venceria: string; regresan: number } | null;
  /** Por qué ya no se puede aceptar, con el texto que daría `resolveFreeze` (`acceptProblem`). Solo en revisión; si no, null. */
  noSePuede: string | null;
};

/** Las solicitudes de pausa, de la más vieja a la más nueva. Por omisión, las que esperan respuesta. Con `id`, solo esa. */
export async function listFreezeRequests(db: DbOrTx, now: Date, opts: { status?: FreezeStatus[]; id?: string } = {}): Promise<FreezeForTeam[]> {
  const status = opts.status ?? ['en_revision'];
  const today = studioDate(now);
  const rules = await getBookingRules(db);
  const rows = await db
    .select({
      r: freezeRequest,
      s: { id: student.id, name: student.name, lastName: student.lastName, phone: student.phone },
      p: { id: studentPackage.id, name: studentPackage.name, startsOn: studentPackage.startsOn, expiresOn: studentPackage.expiresOn },
    })
    .from(freezeRequest)
    .innerJoin(student, eq(student.id, freezeRequest.studentId))
    .innerJoin(studentPackage, eq(studentPackage.id, freezeRequest.packageId))
    .where(and(inArray(freezeRequest.status, status), opts.id ? eq(freezeRequest.id, opts.id) : undefined))
    // Si dos se pidieron a la misma hora, por su id: siempre salen en el mismo orden.
    .orderBy(asc(freezeRequest.createdAt), asc(freezeRequest.id));
  if (rows.length === 0) return [];
  // Las aceptadas dan sus días; una quitada no (sus fechas son las que pidió), pero las dos gastan la pausa del paquete (H1).
  const accepted = await db
    .select({ packageId: freezeRequest.packageId, from: freezeRequest.fromDate, to: freezeRequest.toDate, status: freezeRequest.status })
    .from(freezeRequest)
    .where(and(inArray(freezeRequest.packageId, [...new Set(rows.map((x) => x.p.id))]), inArray(freezeRequest.status, ['aceptada', 'quitada'])));

  const out: FreezeForTeam[] = [];
  for (const { r, s, p } of rows) {
    const mine = accepted.filter((a) => a.packageId === p.id);
    const pauses = mine.filter((a) => a.status === 'aceptada').map(({ from, to }) => ({ from, to }));
    const usada = mine.length > 0;
    const diasUsados = pausedDays({ pauses });
    let alAceptar: FreezeForTeam['alAceptar'] = null;
    let noSePuede: string | null = null;
    if (r.status === 'en_revision') {
      const span = effectiveSpan(r, today);
      noSePuede = acceptProblem({ startsOn: p.startsOn, expiresOn: p.expiresOn, pauses, usada }, span, today, rules);
      if (!noSePuede) {
        const dias = spanDays(span.from, span.to);
        const [{ n }] = await db
          .select({ n: sql<number>`count(*)::int` })
          .from(booking)
          .innerJoin(classSession, eq(classSession.id, booking.classId))
          .where(
            and(
              // Como `liveInSpan` de `resolveFreeze`: de la alumna, de cualquier paquete (tarea 29).
              eq(booking.studentId, r.studentId),
              eq(booking.status, 'reservada'),
              gte(classSession.localDate, span.from),
              lte(classSession.localDate, span.to),
              gt(classSession.startsAt, now),
            ),
          );
        alAceptar = { ...span, dias, venceria: addDays(p.expiresOn, dias), regresan: n };
      }
    }
    out.push({
      id: r.id,
      status: r.status as FreezeStatus,
      reason: r.reason as FreezeReason,
      reasonNote: r.status === 'en_revision' ? r.reasonNote : null,
      createdAt: r.createdAt,
      student: s,
      package: p,
      from: r.fromDate,
      to: r.toDate,
      dias: spanDays(r.fromDate, r.toDate),
      diasUsados,
      diasQuedan: usada ? 0 : Math.max(0, rules.pausaDiasMax - diasUsados),
      teamNote: r.teamNote,
      decidedAt: r.decidedAt,
      alAceptar,
      noSePuede,
    });
  }
  return out;
}

/** Cuántas esperan respuesta («pausas por contestar» en Inicio del panel). */
export async function countPendingFreezes(db: DbOrTx): Promise<number> {
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(freezeRequest).where(eq(freezeRequest.status, 'en_revision'));
  return n;
}
