import { and, asc, eq, gt, inArray, isNull, or, sql } from 'drizzle-orm';
import type { DbOrTx, Tx } from '@/db';
import { booking, classSession, paymentHold, reformer, waitlistEntry } from '@/db/schema';
import { VERSION_DATOS } from '@/lib/avisos/datos';
import { cerrarLugarTx } from '@/lib/compra/lugar';
import { SIN_MARCA, addMovement, claseDelAviso, classLabel, freeReformers, lockStudentRow, notifyStudent, packageOf, takenReformers, type StudioActor } from './core';
import { acomodarFila } from './fila';
import { NOTA_SIN_LUGAR } from './notas';
import { notices } from './notices';
import { studioDate } from './time';

/** Lo que pasó al sacar un reformer de uso. */
export type ReformerFuera = {
  /** Reservas que pasaron a otro reformer de su clase («Cambiamos tu lugar»). */
  movidas: number;
  /** Reservas canceladas porque su clase ya no tenía otro libre (se les regresó la clase, con aviso). */
  canceladas: number;
  /** Ofertas en pie de la lista de espera (en este reformer, o en el que tomó una reserva) que pasaron a otro libre (sin aviso). */
  ofertasMovidas: number;
  /** Ofertas en pie (en este reformer, o en el que tomó una reserva) que, sin otro libre, volvieron a esperar con su turno (sin aviso, G18). */
  ofertasEsperando: number;
};

/** La nota del movimiento que le regresa la clase a quien se quedó sin lugar (vive en `notas.ts`: los historiales la leen). */
export { NOTA_SIN_LUGAR };

/** Todo lo que cambia los reformers va uno detrás del otro: agregar, decir dónde está, sacar de uso y volver a usar. */
export async function candadoReformers(tx: Tx): Promise<void> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext('luma:reformers'))`);
}

type BookingRow = typeof booking.$inferSelect;
type ClassRow = typeof classSession.$inferSelect;

/** Una reserva en el reformer que sale, su clase y a dónde iría (`null`: no cabe en su clase y se cancela). */
export type DestinoReserva = { booking: BookingRow; clase: ClassRow; destino: { id: string; number: number } | null };
/** Lo que pasaría al sacarlo: las clases en pie que aún no empiezan (`ids`, `porId`) y cada reserva con su destino. */
export type PlanReformerFuera = { ids: string[]; porId: Map<string, ClassRow>; reservas: DestinoReserva[] };

/**
 * A dónde iría cada reserva del reformer al sacarlo de uso, sin escribir nada: la vista previa de la hoja y la acción usan
 * este mismo cálculo, así que la hoja dice lo que va a pasar. Con `bloquear` (solo `sacarReformerEnTx`, ya con sus
 * candados), las clases y las reservas se leen `for no key update`.
 * La reserva va antes que la lista de espera (decidido por el usuario el 2026-12-07): el primer reformer en uso (sin este)
 * que nadie tiene en su clase, ni una reserva ni una oferta en pie (`apartados`; una oferta ya vencida no aparta); si no
 * hay, el primero que no tiene reserva (`reservados`, solo reservas): lo apartaba una oferta en pie, que le cede el lugar.
 * Si tampoco hay, ninguno: se cancela. En una clase hay a lo más una reserva en este reformer (índice
 * `booking_class_reformer_idx`), así que dos reservas nunca piden el mismo lugar.
 */
export async function planReformerFuera(db: DbOrTx, reformerId: string, now: Date, opts: { bloquear?: boolean } = {}): Promise<PlanReformerFuera> {
  const qClases = db
    .select()
    .from(classSession)
    .where(and(eq(classSession.status, 'programada'), gt(classSession.startsAt, now)))
    .orderBy(asc(classSession.id));
  const clases = opts.bloquear ? await qClases.for('no key update') : await qClases;
  const porId = new Map(clases.map((c) => [c.id, c]));
  const ids = [...porId.keys()];
  let reservas: BookingRow[] = [];
  if (ids.length > 0) {
    const qReservas = db
      .select()
      .from(booking)
      .where(and(inArray(booking.classId, ids), eq(booking.reformerId, reformerId), eq(booking.status, 'reservada')));
    reservas = opts.bloquear ? await qReservas.for('no key update') : await qReservas;
  }
  const enUso = (await db.select({ id: reformer.id, number: reformer.number }).from(reformer).where(eq(reformer.inUse, true)).orderBy(asc(reformer.number))).filter(
    (r) => r.id !== reformerId,
  );
  const suyas = reservas.map((b) => b.classId);
  const apartados = await takenReformers(db, suyas, { now });
  const reservados = await takenReformers(db, suyas, { soloReservas: true });
  return {
    ids,
    porId,
    reservas: reservas.map((b) => ({
      booking: b,
      clase: porId.get(b.classId)!,
      destino: enUso.find((r) => !apartados.get(b.classId)!.has(r.id)) ?? enUso.find((r) => !reservados.get(b.classId)!.has(r.id)) ?? null,
    })),
  };
}

/**
 * Sacar un reformer de uso (decisión 12 del plan de la 2b; regla 8 del usuario). Vale para las clases en pie que aún no
 * empiezan; las que ya empezaron siguen como estaban. Cada reserva en él pasa al primer reformer en uso que nadie tiene en
 * su clase (por número; una oferta ya vencida no lo aparta, `takenReformers` con `now`) y se le avisa («Cambiamos tu
 * lugar»). La reserva va antes que la lista de espera (decidido por el usuario el 2026-12-07, revisión del plan P2-I2): si
 * no hay ninguno libre, toma el primero que no tiene reserva (`takenReformers` con `soloReservas`), que apartaba una oferta
 * en pie, y esa oferta le cede el lugar. Solo si todos los demás tienen reserva, la suya se cancela como si el estudio la
 * cancelara a tiempo: se le regresa la clase (en el Ilimitado, el movimiento queda en 0), se le acomoda la fila (regla 1) y
 * se le avisa («El estudio canceló tu reserva»). Después, cada oferta en pie que apartaba este reformer, o el lugar que tomó
 * una reserva, pasa a otro libre (sin aviso: el suyo no dice número) o, sin lugar, vuelve a esperar con su turno y sin
 * aviso, como en `expireOffer` (G18). Una oferta ya vencida no se toca: el reloj la vence por el camino de siempre
 * (`expireOffer` ya sabe de reformers fuera de uso). Quien llama revisa antes que esté en uso y que no sea el último; todo
 * va en su transacción. No mueve, cancela ni cambia ninguna clase, así que no le avisa a ninguna coach.
 * Candados: `luma:reformers` (quien llama ya lo tiene: se vuelve a pedir y pasa); la tabla `class_session` en modo
 * `SHARE ROW EXCLUSIVE`, para que mientras tanto ninguna clase se cree, se vuelva a abrir, se mueva, se cancele ni se borre
 * (choca con insert, update y delete; no con leer ni con bloquear una fila): así la lista de abajo son todas las clases
 * donde alguien podría tener este reformer; luego esas clases, por id (Postgres las bloquea en el orden del ORDER BY, como
 * `lockClasses`); luego las alumnas a las que se les cancela, por id; al final la fila del reformer. Quien reservaba a la
 * vez en una de esas clases (reservar bloquea la clase pero no la escribe) ya guardó (y su reserva se mueve aquí) o espera
 * a que esto termine y ya no lo ve en uso. Quien crea una clase o vuelve a abrir una cancelada solo espera la tabla.
 * Con quien ya bloqueó una clase en pie sin empezar y la va a escribir (mover, cambiar la coach, cancelar, cerrar un día,
 * deshacer una extra, guardar el horario) no es una espera sino un **interbloqueo** (revisión del plan, P2-I1): este `LOCK
 * TABLE` entra (es compatible con el ROW SHARE de su `for no key update`), aquí se espera su fila y ella, al escribir, pide
 * ROW EXCLUSIVE y espera la tabla. Postgres lo detecta (`deadlock_timeout`, un segundo) y corta una de las dos con 40P01;
 * las dos van en `inBookingTx`, que la repite, así que terminan las dos (caso 7 de la tarea 16). Lo mismo con dos pasos
 * del reloj (revisión de calidad de la tarea 14, M2): `avisarExtras` (bloquea las extras en pie sin empezar y luego
 * escribe su `aviso_coach_at`) y `closeFinishedClasses` (bloquea a las alumnas en `revisarMetas` y luego escribe el
 * `closed_at` de la clase; choca si una de ellas se queda aquí sin lugar). También van en `inBookingTx`.
 * Una oferta ya vencida que el reloj aún no pasa no aparta: si su reformer lo toma una reserva y luego ese también sale de
 * uso antes del reloj, `expireOffer` la manda a esperar sin «Se acabó el tiempo» (G18) en vez de vencerla. Hacen falta dos
 * salidas de uso en menos de un minuto; se deja así (revisión de calidad de la tarea 14, M3).
 */
export async function sacarReformerEnTx(
  tx: Tx,
  actor: StudioActor,
  reformerId: string,
  now: Date,
  opts: { revisar?: (plan: PlanReformerFuera) => Promise<void> } = {},
): Promise<ReformerFuera> {
  const out: ReformerFuera = { movidas: 0, canceladas: 0, ofertasMovidas: 0, ofertasEsperando: 0 };
  await candadoReformers(tx);
  await tx.execute(sql`lock table class_session in share row exclusive mode`);
  const plan = await planReformerFuera(tx, reformerId, now, { bloquear: true });
  // Quien llama compara lo que se vio con lo de ahora: si lanza, la transacción se deshace y aún no se escribió nada.
  if (opts.revisar) await opts.revisar(plan);
  const { ids, porId } = plan;
  const reservas = plan.reservas.map((x) => x.booking);
  const destino = new Map(plan.reservas.map((x) => [x.booking.id, x.destino]));
  // Las alumnas a las que se les cancela, bloqueadas antes de tocar nada suyo (por id, como `cancelClassInTx`).
  const sinLugar = [...new Set(reservas.filter((b) => destino.get(b.id) === null).map((b) => b.studentId))].sort();
  for (const studentId of sinLugar) await lockStudentRow(tx, studentId);
  await tx.update(reformer).set({ inUse: false }).where(eq(reformer.id, reformerId));
  for (const b of reservas) {
    const cls = porId.get(b.classId)!;
    const label = await classLabel(tx, cls);
    const otro = destino.get(b.id);
    if (otro) {
      await tx.update(booking).set({ reformerId: otro.id, updatedAt: now }).where(eq(booking.id, b.id));
      await notifyStudent(tx, b.studentId, notices.lugarCambiado(b.id, cls.id, label, otro, now));
      out.movidas++;
      continue;
    }
    await tx.update(booking).set({ status: 'cancelada', cancelledAt: now, updatedAt: now, ...SIN_MARCA }).where(eq(booking.id, b.id));
    const pkg = await packageOf(tx, b.packageId);
    // Canceló el estudio, no ella: `clase_cancelada` con su nota, que los historiales leen como «canceló tu reserva» (I-3).
    await addMovement(tx, actor, { pkg, studentId: b.studentId, delta: 1, reason: 'clase_cancelada', bookingId: b.id, note: NOTA_SIN_LUGAR });
    const datos = { v: VERSION_DATOS, tipo: 'reserva_cancelada', clase: await claseDelAviso(tx, cls), version: 'sin_lugar', tarde: false, ilimitado: pkg.classes === null, tardeGasta: false } as const;
    await notifyStudent(tx, b.studentId, notices.reservaSinLugar(b.id, label, pkg.classes === null), { datos });
    out.canceladas++;
  }
  // Regla 1: a quien se le regresó una clase se le acomoda la fila (ya bloqueada arriba).
  const today = studioDate(now);
  for (const studentId of sinLugar) await acomodarFila(tx, studentId, today);
  // Las ofertas en pie que se mueven: las que apartaban este reformer y las que apartaban el lugar que tomó una reserva
  // (`cedidos`, «clase:reformer»: le ceden el lugar). En una clase hay a lo más una oferta por reformer, así que ninguna se
  // repite. Por la hora en que se ofrecieron: si dos de una misma clase buscan lugar, la primera elige primero.
  const cedidos = new Set(
    reservas.flatMap((b) => {
      const d = destino.get(b.id);
      return d ? [`${b.classId}:${d.id}`] : [];
    }),
  );
  // Los lugares apartados mientras pagan (spec 3b §5.7), antes que las ofertas: el del reformer que sale, o el de uno que
  // ahora ocupa una reserva movida (el segundo destino de `planReformerFuera`, `soloReservas`: una reserva le gana a un
  // apartado, como a una oferta; revisión del plan, hallazgo 15), pasa a otro libre; sin libre, se suelta con
  // `reformer_fuera` y su pantalla dice por qué. Las clases ya están bloqueadas por el plan. `ReformerFuera` no los cuenta.
  const apartados =
    ids.length === 0
      ? []
      : await tx
          .select({ id: paymentHold.id, classId: paymentHold.classId, reformerId: paymentHold.reformerId })
          .from(paymentHold)
          .where(and(inArray(paymentHold.classId, ids), eq(paymentHold.status, 'apartado')))
          .orderBy(asc(paymentHold.createdAt), asc(paymentHold.id))
          .for('no key update');
  for (const h of apartados) {
    // `fuera`: su reformer es el que sale; `cedido`: sigue en uso, pero lo tomó una reserva movida (T13).
    const cambio = h.reformerId === reformerId ? 'fuera' : cedidos.has(`${h.classId}:${h.reformerId}`) ? 'cedido' : null;
    if (!cambio) continue;
    // `freeReformers` cuenta este mismo lugar como ocupado y ya no ve el reformer que salió: da otro. Con el que tenía y por
    // qué cambió (el último cambio, si ya se había movido): Pago le dice «Tu lugar cambió: el Reformer 3 salió de uso.» o, si lo
    // cedió, «Tu lugar cambió: ahora es el Reformer 5.» (R36). Sin libre se suelta y esas dos no se tocan: `reformer_fuera`, y
    // `estadoDeCompra` ve si su reformer sigue en uso para no decir que salió.
    const [libre] = await freeReformers(tx, h.classId);
    if (libre) await tx.update(paymentHold).set({ reformerId: libre.id, reformerAntesId: h.reformerId, reformerCambio: cambio }).where(eq(paymentHold.id, h.id));
    else await cerrarLugarTx(tx, h.id, { status: 'soltado', reason: 'reformer_fuera', ofrecer: false }, now);
  }
  const tomados = [...new Set([...destino.values()].flatMap((d) => (d ? [d.id] : [])))];
  const ofertas =
    ids.length === 0
      ? []
      : (
          await tx
            .select({ id: waitlistEntry.id, classId: waitlistEntry.classId, reformerId: waitlistEntry.reformerId })
            .from(waitlistEntry)
            .where(
              and(
                inArray(waitlistEntry.classId, ids),
                inArray(waitlistEntry.reformerId, [reformerId, ...tomados]),
                eq(waitlistEntry.status, 'ofrecida'),
                or(isNull(waitlistEntry.offerExpiresAt), gt(waitlistEntry.offerExpiresAt, now)),
              ),
            )
            .orderBy(asc(waitlistEntry.offeredAt), asc(waitlistEntry.id))
        ).filter((o) => o.reformerId === reformerId || cedidos.has(`${o.classId}:${o.reformerId}`));
  for (const o of ofertas) {
    // `freeReformers` cuenta toda oferta en pie (también las vencidas): así dos ofertas nunca apartan el mismo reformer
    // (índice `waitlist_class_reformer_idx`).
    const [libre] = await freeReformers(tx, o.classId);
    if (libre) {
      await tx.update(waitlistEntry).set({ reformerId: libre.id, updatedAt: now }).where(eq(waitlistEntry.id, o.id));
      out.ofertasMovidas++;
    } else {
      await tx.update(waitlistEntry).set({ status: 'esperando', reformerId: null, offerExpiresAt: null, updatedAt: now }).where(eq(waitlistEntry.id, o.id));
      out.ofertasEsperando++;
    }
  }
  return out;
}
