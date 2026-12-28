import { and, eq, inArray, sql, type SQL } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import {
  acuityImportBooking, acuityImportPackage, acuityImportRun, acuityImportStudent, booking, classSession, creditMovement,
  payment, reformer, sale, studentNotification, studentPackage, studentSession,
} from '@/db/schema';
import { invariantesReservas } from '@/lib/booking/invariantes';
import { addDays } from '@/lib/booking/time';
import { ACUITY_DESCUENTA_AL_RESERVAR } from './paquetes';

/**
 * El cuadre de una corrida (spec §10.3 y §16, R3, R4 y R14). Solo lee. Lo llama `aplicarPlan` dentro de su transacción,
 * antes de confirmar, y también se corre suelto (`acuity:cuadre`), que vale **antes de abrir**: después, lo que hagan
 * las alumnas cambia los saldos y las reservas. Devuelve una frase por cada falla; vacío si cuadra.
 *
 * 1. Cada paquete traído tiene el saldo esperado (`expected_balance`); un Ilimitado, 0.
 * 2. Cada paquete vence a su inicio más su vigencia, y no antes que en Acuity.
 * 3. Cada reserva que entró existe, está `reservada`, es de su alumna y de su paquete, en una clase en pie y en un
 *    reformer en uso. Con `clasesDelPlan` (la `claseKey` de cada reserva del plan: lo pasa `aplicarPlan`), además, en la
 *    clase de su `claseKey`; suelto no se revisa, porque la corrida no guarda la `claseKey`. Suelto, una reserva `tomada`
 *    o `falta` cuya clase cerró el reloj (`closeFinishedClasses`) y ya terminó a la hora del cuadre (`now`, o la de ahora)
 *    va a `o.datos`: cerrar la clase no mueve saldos ni es uso de la app.
 * 4. Las cuentas: el saldo esperado de cada paquete sale de lo que se anotó de sus reservas (con la fórmula de la
 *    corrida: `descuenta_al_reservar` en sus conteos), las sumas coinciden, y las reservas anotadas son las del plan.
 *    Con `false`, además, sus clases salen de lo anotado (`max(base − ya_paso, 0)`; la base es N si venció antes del
 *    corte, 1 si es suelta y R en lo demás), para no repetir el cálculo de `aplicarPlan`.
 * 5. Los invariantes de reservas de cada alumna tocada. El de la vigencia (`5:`) solo cuenta en los paquetes de la
 *    corrida: en los que ya tenía, «Ajustar» en el panel mueve el vencimiento a propósito y no es una falla de ella.
 * 6. Ninguna alumna importada recibió avisos desde la hora de la corrida. Suelto no cuentan los que el reloj manda solo
 *    (`AVISOS_DEL_RELOJ`: recordatorio, «Tu paquete vence», meta y los de la lista de espera): van a `o.datos`.
 * 7. Ninguna venta ni pago de esas alumnas desde la hora de la corrida.
 * 8. Solo suelto: ninguna de ellas usó la app desde la hora de la corrida, sin depender de los avisos: ni un movimiento
 *    de clases que no sea de la corrida (otra transacción que la de `acuity_import_run`), ni una sesión nueva.
 *
 * «Desde la hora de la corrida», para 6 y 7: dentro de la transacción (`dentroDeLaCorrida`), desde su inicio (`now()` de
 * la base, o `applied_at` si es antes), y así se ven también los avisos con `clock_timestamp()` (`horaReal`, como los de
 * `avisarATodas`); y solo lo que escribió esta transacción (`deEstaTransaccion`), para que no la detenga un aviso o una
 * venta que otra conexión confirmó a la vez. Suelto, desde `applied_at` (o desde el alta de sus paquetes en la base, si es
 * antes), venga de donde venga.
 */
export async function cuadrar(
  db: DbOrTx,
  runId: string,
  now?: Date,
  o: { dentroDeLaCorrida?: boolean; clasesDelPlan?: ReadonlyMap<string, string>; datos?: string[] } = {},
): Promise<string[]> {
  const [run] = await db.select().from(acuityImportRun).where(eq(acuityImportRun.id, runId));
  if (!run) return [`No hay una corrida con el id ${runId}`];
  const out: string[] = [];
  const descuenta = run.conteos.descuenta_al_reservar === undefined ? ACUITY_DESCUENTA_AL_RESERVAR : run.conteos.descuenta_al_reservar === 1;

  const alumnas = await db.select({ studentId: acuityImportStudent.studentId, email: acuityImportStudent.email }).from(acuityImportStudent).where(eq(acuityImportStudent.runId, runId));
  const ids = alumnas.map((a) => a.studentId);
  const paquetes = await db
    .select({
      packageId: acuityImportPackage.packageId, code: acuityImportPackage.code, remaining: acuityImportPackage.remaining,
      bookingsFromCut: acuityImportPackage.bookingsFromCut, expected: acuityImportPackage.expectedBalance, acuityExpiresOn: acuityImportPackage.acuityExpiresOn,
      studentId: studentPackage.studentId, classes: studentPackage.classes, startsOn: studentPackage.startsOn,
      expiresOn: studentPackage.expiresOn, validityDays: studentPackage.validityDays, voidedAt: studentPackage.voidedAt,
    })
    .from(acuityImportPackage)
    .innerJoin(studentPackage, eq(studentPackage.id, acuityImportPackage.packageId))
    .where(eq(acuityImportPackage.runId, runId))
    .orderBy(acuityImportPackage.code);
  const pkgIds = paquetes.map((p) => p.packageId);
  const saldos = new Map(
    pkgIds.length === 0
      ? []
      : (
          await db
            .select({ packageId: creditMovement.packageId, total: sql<number>`coalesce(sum(${creditMovement.delta}), 0)::int` })
            .from(creditMovement)
            .where(inArray(creditMovement.packageId, pkgIds))
            .groupBy(creditMovement.packageId)
        ).map((s) => [s.packageId, s.total]),
  );
  const reservas = await db
    .select({ acuityId: acuityImportBooking.acuityId, studentId: acuityImportBooking.studentId, packageId: acuityImportBooking.packageId, bookingId: acuityImportBooking.bookingId, outcome: acuityImportBooking.outcome, reason: acuityImportBooking.reason })
    .from(acuityImportBooking)
    .where(eq(acuityImportBooking.runId, runId))
    .orderBy(acuityImportBooking.acuityId);
  const correoDe = new Map(alumnas.map((a) => [a.studentId, a.email]));
  const nombre = (p: (typeof paquetes)[number]) => `Paquete ${p.code} (${correoDe.get(p.studentId) ?? p.studentId})`;

  // 1 y 2.
  for (const p of paquetes) {
    const saldo = saldos.get(p.packageId) ?? 0;
    if (p.voidedAt) out.push(`${nombre(p)}: está anulado`);
    if (p.classes === null) {
      if (saldo !== 0) out.push(`${nombre(p)}: es Ilimitado y suma ${saldo}, debía 0`);
      if (p.expected !== 0) out.push(`${nombre(p)}: es Ilimitado y su saldo esperado es ${p.expected}, debía 0`);
    } else if (saldo !== p.expected) {
      out.push(`${nombre(p)}: saldo ${saldo}, debía ${p.expected}`);
    }
    if (addDays(p.startsOn, p.validityDays) !== p.expiresOn) out.push(`${nombre(p)}: empieza el ${p.startsOn} con ${p.validityDays} días y vence el ${p.expiresOn}`);
    if (p.acuityExpiresOn !== null && p.expiresOn < p.acuityExpiresOn) out.push(`${nombre(p)}: vence el ${p.expiresOn}, antes que en Acuity (${p.acuityExpiresOn})`);
  }

  // 3.
  const entraron = reservas.filter((r) => r.outcome === 'entro');
  const bookingIds = entraron.flatMap((r) => (r.bookingId ? [r.bookingId] : []));
  const hechas = new Map(
    bookingIds.length === 0
      ? []
      : (
          await db
            .select({
              id: booking.id, status: booking.status, studentId: booking.studentId, packageId: booking.packageId, clase: classSession.status,
              inicio: classSession.startsAt, minutos: classSession.durationMinutes, cerrada: classSession.closedAt, enUso: reformer.inUse,
            })
            .from(booking)
            .innerJoin(classSession, eq(classSession.id, booking.classId))
            .innerJoin(reformer, eq(reformer.id, booking.reformerId))
            .where(inArray(booking.id, bookingIds))
        ).map((b) => [b.id, b]),
  );
  for (const r of entraron) {
    const b = r.bookingId ? hechas.get(r.bookingId) : undefined;
    const quien = `Reserva ${r.acuityId} (${(r.studentId && correoDe.get(r.studentId)) ?? r.studentId})`;
    if (!b) {
      out.push(`${quien}: no está en LÜMA`);
      continue;
    }
    const horaDelCuadre = (now ?? new Date()).getTime();
    const yaPaso = !o.dentroDeLaCorrida && (b.status === 'tomada' || b.status === 'falta') && b.cerrada !== null && b.inicio.getTime() + b.minutos * 60_000 <= horaDelCuadre;
    if (yaPaso) o.datos?.push(`${quien}: su clase ya pasó y quedó ${b.status === 'tomada' ? 'tomada' : 'como falta'}; no cuenta como uso de la app`);
    else if (b.status !== 'reservada') out.push(`${quien}: está ${b.status}, debía estar reservada`);
    if (b.studentId !== r.studentId) out.push(`${quien}: es de otra alumna`);
    if (b.packageId !== r.packageId) out.push(`${quien}: es de otro paquete`);
    if (b.clase !== 'programada') out.push(`${quien}: su clase no está en pie`);
    if (!b.enUso) out.push(`${quien}: su reformer no está en uso`);
    if (o.clasesDelPlan) {
      const clave = o.clasesDelPlan.get(r.acuityId);
      if (clave === undefined) out.push(`${quien}: no está en el plan`);
      else if (b.inicio.toISOString() !== clave) out.push(`${quien}: está en la clase del ${b.inicio.toISOString()}, y en Acuity era la del ${clave}`);
    }
  }

  // 4. El saldo esperado sale de lo anotado: R + las que no entraron con su código, sin `ya_paso` (si Acuity descuenta
  // al reservar), o las clases que salen de lo anotado menos las que entraron (si no). Con `false` no se usan las clases
  // del paquete: así un `clases` mal hecho no cuadraría consigo mismo.
  let sumaSaldos = 0;
  let sumaEsperada = 0;
  for (const p of paquetes.filter((x) => x.classes !== null)) {
    const suyas = reservas.filter((r) => r.packageId === p.packageId);
    let deLoAnotado: number;
    if (descuenta) {
      deLoAnotado = (p.remaining ?? 0) + suyas.filter((r) => r.outcome === 'no_entro' && r.reason !== 'ya_paso').length;
    } else {
      // La base, como `planearPaquetes` con `false`: N del vencido antes del corte (R = 0), 1 de la suelta, R en lo demás.
      const base = p.code.startsWith('suelta:')
        ? 1
        : p.acuityExpiresOn !== null && p.acuityExpiresOn < run.corte
          ? p.bookingsFromCut
          : (p.remaining ?? 0);
      const yaPaso = suyas.filter((r) => r.outcome === 'no_entro' && r.reason === 'ya_paso').length;
      const clases = Math.max(base - yaPaso, 0);
      if (p.classes !== clases) out.push(`${nombre(p)}: tiene ${p.classes} clases, y de lo anotado salen ${clases}`);
      deLoAnotado = clases - suyas.filter((r) => r.outcome === 'entro').length;
    }
    if (deLoAnotado !== p.expected) out.push(`${nombre(p)}: su saldo esperado es ${p.expected}, y de sus reservas sale ${deLoAnotado}`);
    sumaSaldos += saldos.get(p.packageId) ?? 0;
    sumaEsperada += deLoAnotado;
  }
  if (sumaSaldos !== sumaEsperada) out.push(`La suma de los saldos traídos es ${sumaSaldos}, y debía ser ${sumaEsperada}`);
  const planEntran = run.conteos.reservas_entran ?? 0;
  const planNoEntran = run.conteos.reservas_no_entran ?? 0;
  if (entraron.length !== planEntran) out.push(`Entraron ${entraron.length} reservas, y el plan decía ${planEntran}`);
  if (reservas.length !== planEntran + planNoEntran) out.push(`Se anotaron ${reservas.length} reservas de Acuity, y el plan traía ${planEntran + planNoEntran}`);

  // 5.
  const cuando = now ?? run.appliedAt;
  // El invariante nombra el paquete con los primeros 4 de su id y su vencimiento. Si otro coincidiera en los dos, su
  // falla se queda: de más, nunca de menos.
  const vigenciaDeLaCorrida = paquetes.map((p) => `5: ${p.packageId.slice(0, 4)} vence el ${p.expiresOn},`);
  for (const a of alumnas) {
    for (const f of await invariantesReservas(db, a.studentId, cuando)) {
      if (!f.startsWith('5:') || vigenciaDeLaCorrida.some((x) => f.startsWith(x))) out.push(`Alumna ${a.email}: ${f}`);
    }
  }

  if (ids.length > 0) {
    // 6 y 7. Se compara en la base, no en JavaScript (que solo guarda milésimas), y con la hora más temprana de las dos:
    // `applied_at` lo pone el reloj de la app, y la base tiene el suyo.
    const aplicada = sql`${run.appliedAt.toISOString()}::timestamptz`;
    const alta = pkgIds.length === 0
      ? aplicada
      : sql`coalesce((select min(${creditMovement.createdAt}) from ${creditMovement} where ${and(inArray(creditMovement.packageId, pkgIds), eq(creditMovement.reason, 'alta'))}), ${aplicada})`;
    const desde = o.dentroDeLaCorrida ? sql`least(now(), ${aplicada})` : sql`least(${aplicada}, ${alta})`;
    const deLaCorrida = (tabla: typeof studentNotification | typeof sale | typeof payment) => (o.dentroDeLaCorrida ? deEstaTransaccion(tabla) : sql`true`);

    // 6. Dentro de la corrida cuenta todo aviso (el reloj no corre ahí); suelto, los del reloj van aparte.
    const delReloj = o.dentroDeLaCorrida ? sql`false` : inArray(studentNotification.kind, AVISOS_DEL_RELOJ);
    const avisos = await db
      .select({ studentId: studentNotification.studentId, reloj: sql<boolean>`${delReloj}`, n: sql<number>`count(*)::int` })
      .from(studentNotification)
      .where(and(inArray(studentNotification.studentId, ids), sql`${studentNotification.createdAt} >= ${desde}`, deLaCorrida(studentNotification)))
      .groupBy(studentNotification.studentId, sql`2`)
      .orderBy(studentNotification.studentId);
    for (const x of avisos) {
      const quien = `Alumna ${correoDe.get(x.studentId)}`;
      if (x.reloj) o.datos?.push(`${quien}: recibió ${x.n} ${x.n === 1 ? 'aviso' : 'avisos'} del reloj (recordatorio de clase, «Tu paquete vence», meta, oferta o lugar de la lista de espera); no cuenta como uso de la app`);
      else out.push(`${quien}: recibió ${x.n} ${x.n === 1 ? 'aviso' : 'avisos'} en la corrida`);
    }

    // 7.
    const ventas = await db
      .select({ id: sale.id, studentId: sale.studentId })
      .from(sale)
      .where(and(inArray(sale.studentId, ids), sql`${sale.createdAt} >= ${desde}`, deLaCorrida(sale)));
    for (const v of ventas) out.push(`Alumna ${correoDe.get(v.studentId!)}: tiene una venta nueva`);
    const pagos = await db
      .select({ id: payment.id, studentId: sale.studentId })
      .from(payment)
      .innerJoin(sale, eq(sale.id, payment.saleId))
      .where(and(inArray(sale.studentId, ids), sql`${payment.createdAt} >= ${desde}`, deLaCorrida(payment)));
    for (const x of pagos) out.push(`Alumna ${correoDe.get(x.studentId!)}: tiene un pago nuevo`);

    // 8. Solo suelto. Los movimientos de la corrida llevan el `xmin` de su fila en `acuity_import_run` (un movimiento no
    // se edita: su `xmin` no cambia).
    if (!o.dentroDeLaCorrida) {
      const movimientos = await db
        .select({ studentId: creditMovement.studentId, n: sql<number>`count(*)::int` })
        .from(creditMovement)
        .where(
          and(
            inArray(creditMovement.studentId, ids),
            sql`${creditMovement.createdAt} >= ${desde}`,
            sql`${creditMovement}.xmin <> (select r.xmin from ${acuityImportRun} r where r.id = ${runId})`,
          ),
        )
        .groupBy(creditMovement.studentId)
        .orderBy(creditMovement.studentId);
      for (const x of movimientos) out.push(`Alumna ${correoDe.get(x.studentId)}: tiene ${x.n} ${x.n === 1 ? 'movimiento' : 'movimientos'} de clases después de la corrida`);
      const sesiones = await db
        .selectDistinct({ studentId: studentSession.userId })
        .from(studentSession)
        .where(and(inArray(studentSession.userId, ids), sql`${studentSession.createdAt} >= ${desde}`))
        .orderBy(studentSession.userId);
      for (const x of sesiones) out.push(`Alumna ${correoDe.get(x.studentId)}: entró a la app después de la corrida`);
    }
  }

  return out;
}

/**
 * Los avisos que el reloj de la app puede mandar solo, sin que la alumna haga nada ni le cambie el saldo: el
 * recordatorio de clase (`sendReminders`), «Tu paquete vence» (`sendExpiryNotices`), la meta al cerrar una clase
 * (`closeFinishedClasses` → `revisarMetas`), y los de la lista de espera de quien ya estaba en una: la oferta vencida
 * (`tiempo_acabado`) y el lugar que se libera (`lugar_liberado`, `lugar_para_todas`; `expireOffers` → `offerFreePlaces`,
 * `offerFreePlacesTick`). Algunos también salen cuando alguien toca la clase (`tiempo_acabado`, por ejemplo, también
 * cuando ella llega tarde a tomar el lugar); aun así ninguno mueve un saldo, y lo que sí lo mueve lo ve el punto 8.
 */
export const AVISOS_DEL_RELOJ = ['recordatorio', 'paquete_vence', 'meta', 'tiempo_acabado', 'lugar_liberado', 'lugar_para_todas'] as const;

/**
 * La fila la escribió esta transacción o uno de sus savepoints (6 y 7 de `cuadrar`, dentro de la corrida). Una fila que
 * se ve y cuyo `xmin` sigue «en curso» es de esta transacción: las de otra en curso no se ven. `xmin = txid_current()`
 * no basta: lo de un savepoint lleva su propio `xid`, mayor que el de la transacción. `xmin` es `xid` de 32 bits y
 * `pg_xact_status` pide `xid8`: se arma con `pg_current_xact_id()` más la distancia de 32 bits entre los dos, tomada entre
 * −2³¹ y 2³¹ (Postgres nunca deja dos `xid` vivos más lejos), así que sirve aunque el contador haya dado la vuelta.
 * Necesita Postgres 13 o más (PGlite y el de la prueba pg son 17 o más).
 */
function deEstaTransaccion(tabla: typeof studentNotification | typeof sale | typeof payment) {
  const xid8 = xid8Desde(sql`${tabla}.xmin::text::bigint`, sql`pg_current_xact_id()::text::bigint`);
  return sql`pg_xact_status(${xid8}::text::xid8) = 'in progress'`;
}

/**
 * El `xid8` (como `bigint`) de un `xid` de 32 bits (`xmin`), tomado de la época de `yo` (un `xid8` como `bigint`): `yo`
 * más la distancia de 32 bits entre los dos, entre −2³¹ y 2³¹. Si el contador dio la vuelta entre ellos, cae en la
 * época anterior o en la siguiente.
 */
export function xid8Desde(xmin: SQL, yo: SQL): SQL {
  return sql`(${yo} + ((${xmin} - (${yo} & 4294967295) + 6442450944) % 4294967296) - 2147483648)`;
}
