import { and, count, desc, eq, inArray, isNull } from 'drizzle-orm';
import type { Db, Tx } from '@/db';
import { auditLog, booking, classSession, creditMovement, packageAdjustment, studentPackage, type AdjustReason } from '@/db/schema';
import { clasesQuedan } from '@/lib/alumna/saldo';
import { logAudit } from '@/lib/audit';
import { NO_PAQUETE } from '@/lib/booking/anular';
import { HOLDING, addMovement, balanceOf, inBookingTx, loadPackages, lockClass, lockStudent } from '@/lib/booking/core';
import { enFila } from '@/lib/booking/decide';
import { acomodarFila } from '@/lib/booking/fila';
import { SIN_USAR_VENCIDO } from '@/lib/booking/notas';
import { addDays, dayMonth, isRealDate, studioDate, unAnoDespues } from '@/lib/booking/time';
import { vencidoAlDevolver } from '@/lib/booking/vencido';
import { UserFacingError } from '@/lib/errors';
import { textoVenceMuyLejos } from '@/lib/panel/alumnas/ajustar';
import { isStudentId, isUuid } from '@/lib/validation';
import { SIN_PERMISO, puede, type Equipo } from './acceso';
import { NO_ALUMNA } from './alumna-datos';
import { nombreDe } from './reservas';

/*
 * Devolver una clase, ajustar un paquete y deshacer (D-37). Los movimientos de clases van a `credit_movement` (que no se
 * edita ni se borra); el porqué y lo necesario para deshacer, a `package_adjustment`. Con la alumna bloqueada, en una
 * transacción, con su bitácora.
 */

export { SIN_USAR_VENCIDO };
export const MOTIVOS_DEVOLVER = ['se_enfermo', 'error_nuestro', 'cortesia', 'otro'] as const;
export const MOTIVOS_AJUSTAR = ['salud_viaje', 'correccion', 'cortesia', 'otro'] as const;
export const MOTIVO_TEXTO: Record<AdjustReason, string> = {
  se_enfermo: 'Se enfermó', error_nuestro: 'Error nuestro', cortesia: 'Cortesía', otro: 'Otro', salud_viaje: 'Salud o viaje', correccion: 'Corrección',
};
/**
 * La bitácora de devolver y ajustar (`devolverClase`, `ajustarPaquete`) sin el motivo: «Le regresó a Ana una clase · Se
 * enfermó» → «Le regresó a Ana una clase». Los dos textos terminan en « · » y su `MOTIVO_TEXTO`: solo se corta si lo que
 * sigue al último « · » es uno de ellos. Lo usa «Lo último» del Inicio (el motivo puede hablar de su salud); la ficha y la bitácora
 * lo enseñan completo.
 */
export function sinElMotivo(summary: string): string {
  const corte = summary.lastIndexOf(' · ');
  return corte !== -1 && Object.values(MOTIVO_TEXTO).includes(summary.slice(corte + 3)) ? summary.slice(0, corte) : summary;
}
/** La nota de los movimientos que escribe «Deshacer»; los reportes la usan para no contarlos (`reportes/fin-de-paquete.ts`). */
export const SE_DESHIZO = 'Se deshizo';
/** Días que se le dan con el paquete vencido (D-37, 3). */
export const DIAS_VENCIDO = [7, 15, 30] as const;
export type MotivoDevolver = (typeof MOTIVOS_DEVOLVER)[number];
export type DiasVencido = (typeof DIAS_VENCIDO)[number];

const NO_CLASE = 'No encontramos esa clase.';
/** El Ilimitado no lleva cuenta de clases (lo dicen también «Cancelar tarde y regresar» y su prueba). */
export const ILIMITADO = 'Su paquete es ilimitado: no hay clase que devolver.';

/** La alumna bloqueada, con el texto para el equipo. */
async function bloquear(tx: Tx, studentId: string) {
  try {
    await lockStudent(tx, studentId);
  } catch (err) {
    if (err instanceof UserFacingError) throw new UserFacingError(NO_ALUMNA);
    throw err;
  }
}

/** Cuántos movimientos tiene el paquete: deshacer compara este número con el de justo después del cambio (B6). */
export async function movimientosDe(tx: Tx, packageId: string): Promise<number> {
  const [{ n }] = await tx.select({ n: count() }).from(creditMovement).where(eq(creditMovement.packageId, packageId));
  return n;
}

const resumen = async (tx: Tx, studentId: string, packageId: string, today: string) => {
  // Con los anulados: el paquete del cambio siempre está (aunque se haya anulado después); las clases, de los que cuentan.
  const pkgs = await loadPackages(tx, studentId, { conAnulados: true });
  return { quedan: clasesQuedan(pkgs.filter((p) => !p.anulado), today), vence: pkgs.find((p) => p.id === packageId)!.expiresOn };
};

/**
 * Le regresa una clase concreta que perdió (faltó o canceló tarde). Con el paquete vencido, pide `dias` (7, 15 o 30, desde
 * hoy) y «Devolver con el paquete vencido»; sin ese permiso, se lo pide a Gerencia. Con el paquete vencido queda con esa
 * sola clase: antes del +1 se le quitan las que no usó (B4). Nunca sale sola: es para un error.
 * Candados: la clase de esa reserva y luego la alumna, como `markAttendance` (C8): así no se cruza con corregir la lista.
 * El cuerpo vive en `devolverEnTx` (lo usa también `cancelarTardeYRegresar`); aquí, la transacción y la bitácora.
 */
export async function devolverClase(db: Db, e: Equipo, input: { studentId: string; bookingId: string; motivo: MotivoDevolver; dias?: DiasVencido }, now: Date) {
  puede(e, 'clases.devolver');
  if (!isStudentId(input.studentId)) throw new UserFacingError(NO_ALUMNA);
  if (!isUuid(input.bookingId)) throw new UserFacingError(NO_CLASE);
  return inBookingTx(db, async (tx) => {
    // Desde la ficha, el último día del paquete ya cuenta como vencido (`vencidoAlDevolver`, caso 3 del dinero, 2026-12-12).
    const r = await devolverEnTx(tx, e, input, now, { ultimoDiaVencido: true });
    const dias = r.vencido ? ` y ${input.dias} días` : '';
    await logAudit(tx, {
      actorId: e.id, action: 'alumna.devolver', entity: 'alumna', entityId: input.studentId,
      summary: `Le regresó a ${await nombreDe(tx, input.studentId)} una clase${dias} · ${MOTIVO_TEXTO[input.motivo]}`,
    });
    // `puedeDeshacer`: el aviso «Listo» enseña «Deshacer» solo si es true (C7).
    return { adjustmentId: r.adjustmentId, puedeDeshacer: r.puedeDeshacer, quedan: r.quedan, vence: r.vence };
  });
}

/**
 * El cuerpo de `devolverClase` en una transacción ya abierta, sin la bitácora: la escribe quien llama (`devolverClase`,
 * «Le regresó…»; `cancelarTardeYRegresar`, la suya). Pide «Devolver una clase» y, con el paquete vencido, «Devolver con el
 * paquete vencido». Toma los candados de `devolverClase` en su orden (la clase de la reserva y luego la alumna); si quien
 * llama ya los tiene, volver a pedirlos no cambia nada. `vencido`: se le dieron días (para el texto de la bitácora).
 * `ultimoDiaVencido` (solo «Devolver una clase» de la ficha): su último día ya cuenta como vencido (`vencidoAlDevolver`).
 * «Cancelar tarde y regresar» de Clases no lo pasa: su hoja no pide días.
 */
export async function devolverEnTx(
  tx: Tx,
  e: Equipo,
  input: { studentId: string; bookingId: string; motivo: MotivoDevolver; dias?: DiasVencido },
  now: Date,
  o: { ultimoDiaVencido?: boolean } = {},
): Promise<{ adjustmentId: string; puedeDeshacer: boolean; quedan: number; vence: string; vencido: boolean }> {
  const actor = puede(e, 'clases.devolver');
  if (!isUuid(input.bookingId)) throw new UserFacingError(NO_CLASE);
  const today = studioDate(now);
  // De qué clase es, sin candado, solo para saber qué clase bloquear (como `classOfBooking`); ya bloqueada, se vuelve a ver.
  const [seen] = await tx.select({ classId: booking.classId }).from(booking).where(and(eq(booking.id, input.bookingId), eq(booking.studentId, input.studentId)));
  if (!seen) throw new UserFacingError(NO_CLASE);
  await lockClass(tx, seen.classId);
  await bloquear(tx, input.studentId);
  const [b] = await tx.select().from(booking).where(and(eq(booking.id, input.bookingId), eq(booking.studentId, input.studentId))).for('no key update');
  if (!b || b.classId !== seen.classId) throw new UserFacingError(NO_CLASE);
  if (b.status !== 'falta' && b.status !== 'cancelada_tarde') throw new UserFacingError('Esa clase no se perdió: no hay nada que devolver.');
  const [ya] = await tx
    .select({ id: packageAdjustment.id })
    .from(packageAdjustment)
    .where(and(eq(packageAdjustment.bookingId, b.id), eq(packageAdjustment.kind, 'devolver'), isNull(packageAdjustment.undoneAt)));
  if (ya) throw new UserFacingError('Esa clase ya se le devolvió.');
  const [pkg] = await tx.select().from(studentPackage).where(eq(studentPackage.id, b.packageId));
  // Un paquete anulado no recibe clases (spec del dinero, M8). El texto de Fable («Ese paquete se anuló.») llega con el 3c.
  if (pkg.voidedAt) throw new UserFacingError(NO_PAQUETE);
  if (pkg.classes === null) throw new UserFacingError(ILIMITADO);
  const vencido = o.ultimoDiaVencido ? vencidoAlDevolver(pkg.expiresOn, today) : pkg.expiresOn < today;
  let expiresAfter = pkg.expiresOn;
  let vencidasQuitadas = 0;
  if (vencido) {
    if (!e.permissions.has('clases.devolver_vencido')) throw new UserFacingError('Su paquete ya venció. Pídele a Gerencia que se la devuelva.');
    if (!input.dias) throw new UserFacingError('Su paquete ya venció: elige cuántos días darle.', 'dias');
    expiresAfter = addDays(today, input.dias);
    await tx.update(studentPackage).set({ expiresOn: expiresAfter }).where(eq(studentPackage.id, pkg.id));
    // Las que no usó no regresan (decidido por el usuario el 2026-12-07, pregunta 5): queda exactamente con la devuelta.
    const sinUsar = await balanceOf(tx, pkg.id);
    if (sinUsar > 0) {
      await addMovement(tx, actor, { pkg, studentId: input.studentId, delta: -sinUsar, reason: 'ajuste', note: SIN_USAR_VENCIDO });
      vencidasQuitadas = sinUsar;
    }
  } else if (input.dias) {
    throw new UserFacingError('Su paquete sigue vigente: no hace falta darle días.', 'dias');
  }
  await addMovement(tx, actor, { pkg, studentId: input.studentId, delta: 1, reason: 'devolucion', bookingId: b.id, note: MOTIVO_TEXTO[input.motivo] });
  const filaMovida = (await acomodarFila(tx, input.studentId, today)) > 0;
  const [adj] = await tx
    .insert(packageAdjustment)
    .values({
      studentId: input.studentId, packageId: pkg.id, kind: 'devolver', bookingId: b.id, reason: input.motivo, classesDelta: 1, vencidasQuitadas,
      expiresBefore: pkg.expiresOn, expiresAfter, movimientosDespues: await movimientosDe(tx, pkg.id), filaMovida, createdBy: e.id, createdAt: now,
    })
    .returning({ id: packageAdjustment.id });
  return { adjustmentId: adj.id, puedeDeshacer: !filaMovida, vencido, ...(await resumen(tx, input.studentId, pkg.id, today)) };
}

/** Lo más que se le puede dejar al ajustar (decisión 10). */
export const QUEDAN_MAX = 200;
export const QUEDAN_FUERA = `Las clases van de 0 a ${QUEDAN_MAX}.`;
export const FECHA_NO_EXISTE = 'Esa fecha no existe.';
/**
 * Lo más lejos que puede vencer un paquete al ajustarlo: un año desde hoy (caso 6 de la revisión del dinero de Fable,
 * decidido por el usuario el 2026-12-12). Sin tope, un «9999-12-31» desbordaba `addDays` (los «+N» y la fila que empieza al
 * día siguiente). El error es el del dibujo (caso 14, aprobado el 2026-12-12): «Lo más lejos que puede vencer es el 12 dic
 * 2027, a un año de hoy.» (`textoVenceMuyLejos`, el mismo que enseña la hoja).
 */
export const venceTope = (hoy: string) => unAnoDespues(hoy);
export const venceMuyLejosTexto = (hoy: string) => textoVenceMuyLejos(hoy);

/**
 * Su paquete cambió con la hoja de Ajustar abierta (reservó, canceló, otro ajuste): lo que vio al abrir ya no es lo de ahora
 * (caso 16 del dinero, opción A, aprobada el 2026-12-12). No se guarda: la hoja vuelve a leer y se pone al día sola.
 */
export const PAQUETE_CAMBIO_AL_AJUSTAR = 'Su paquete cambió mientras lo ajustabas. Ya está al día: revisa y vuelve a guardar.';

/** La última clase en pie (reservada, tomada o falta) de ese paquete, o null. El vencimiento no puede quedar antes (invariante 1). */
async function ultimaClaseDe(tx: Tx, packageId: string): Promise<string | null> {
  const [u] = await tx
    .select({ d: classSession.localDate })
    .from(booking)
    .innerJoin(classSession, eq(classSession.id, booking.classId))
    .where(and(eq(booking.packageId, packageId), inArray(booking.status, HOLDING)))
    .orderBy(desc(classSession.localDate))
    .limit(1);
  return u?.d ?? null;
}

/**
 * Solo Gerencia (`saldo.ajustar`): cuántas clases le quedan (`quedan`, el número final, no lo que se suma) y el día en que
 * vence, con su motivo. Un paquete en fila no se ajusta (decidido por el usuario el 2026-12-07, pregunta 8); un Ilimitado
 * solo cambia su vencimiento. Cambiar solo la fecha no escribe movimiento de clases. El vencimiento no queda antes de una
 * clase en pie de ese paquete (C6). Si la fila se movió con el cambio, queda anotado y no se deshace (C7).
 * `vio`: lo que la hoja enseñó al abrir (las clases como las dice la ficha y su vencimiento). Si ya no es lo de ahora, dentro
 * de la misma transacción y con la alumna bloqueada, no se guarda (`PAQUETE_CAMBIO_AL_AJUSTAR`, campo `vio`; caso 16 del
 * dinero): `quedan` es un número final, y con una reserva de por medio regalaría una clase. La acción lo pide siempre.
 */
export async function ajustarPaquete(
  db: Db,
  e: Equipo,
  input: { studentId: string; packageId: string; quedan?: number; vence?: string; motivo: (typeof MOTIVOS_AJUSTAR)[number]; vio?: { quedan: number | null; vence: string } },
  now: Date,
) {
  const actor = puede(e, 'saldo.ajustar');
  if (!isStudentId(input.studentId)) throw new UserFacingError(NO_ALUMNA);
  if (!isUuid(input.packageId)) throw new UserFacingError(NO_PAQUETE);
  // El esquema de la acción ya lo revisa; el servicio también, por si lo llaman sin pasar por él (como `venderEnTx`;
  // revisión en xhigh, 4): un −3 o un 2.5 no llegan a `addMovement`, ni un «2026-02-30» a `expires_on`.
  if (input.quedan !== undefined && (!Number.isInteger(input.quedan) || input.quedan < 0 || input.quedan > QUEDAN_MAX)) throw new UserFacingError(QUEDAN_FUERA, 'quedan');
  if (input.vence !== undefined && !isRealDate(input.vence)) throw new UserFacingError(FECHA_NO_EXISTE, 'vence');
  const today = studioDate(now);
  return inBookingTx(db, async (tx) => {
    await bloquear(tx, input.studentId);
    const [pkg] = await tx.select().from(studentPackage).where(and(eq(studentPackage.id, input.packageId), eq(studentPackage.studentId, input.studentId)));
    if (!pkg || pkg.voidedAt) throw new UserFacingError(NO_PAQUETE);
    if (enFila(pkg, today)) throw new UserFacingError('Ese paquete todavía espera en fila: ajusta el que está usando.');
    if (input.quedan !== undefined && pkg.classes === null) throw new UserFacingError('Su paquete es ilimitado: no lleva cuenta de clases.', 'quedan');
    const saldo = await balanceOf(tx, pkg.id);
    // Lo que la ficha enseña de este paquete (`fichaAlumna`): vencido, 0; el Ilimitado no lleva cuenta.
    // Si ya está como lo pide (el primer envío llegó y su respuesta se perdió), sigue: dirá «No cambiaste nada.» y la hoja lo
    // toma por guardado (`yaSeHabiaAjustado`). Así nada cambia dos veces ni se regala.
    if (input.vio) {
      const ahora = pkg.classes === null ? null : pkg.expiresOn < today ? 0 : Math.max(saldo, 0);
      const comoLoPide = (input.quedan === undefined || input.quedan === ahora) && (input.vence === undefined || input.vence === pkg.expiresOn);
      if ((input.vio.quedan !== ahora || input.vio.vence !== pkg.expiresOn) && !comoLoPide) throw new UserFacingError(PAQUETE_CAMBIO_AL_AJUSTAR, 'vio');
    }
    // Revivir un vencido que cuenta clases (revisión adversaria del dinero, 2): como al devolver con el paquete vencido
    // (`devolverEnTx`), las que no usó se cierran primero («Clases sin usar del paquete vencido») y el ajuste es +N desde 0.
    // Sin esto, con 11 sin usar (la ficha enseña 0) y «le deja 2», el cambio decía −9; y con justo 11, ni salía en la bitácora.
    const revive = pkg.expiresOn < today && pkg.classes !== null;
    const vencidasQuitadas = revive ? Math.max(saldo, 0) : 0;
    const desde = saldo - vencidasQuitadas;
    const delta = input.quedan === undefined ? 0 : input.quedan - desde;
    const expiresAfter = input.vence ?? pkg.expiresOn;
    if (expiresAfter < pkg.startsOn) throw new UserFacingError('No puede vencer antes de empezar.', 'vence');
    // El tope de un año, solo si la fecha cambia: uno que ya venciera más lejos (no debería haberlo) se puede ajustar en clases.
    if (expiresAfter !== pkg.expiresOn && expiresAfter > venceTope(today)) throw new UserFacingError(venceMuyLejosTexto(today), 'vence');
    // Revivir un vencido pide clases y días (lo apartado, grupo F, `f-vencido`, aprobado el 2026-12-12). La pantalla ya lo
    // pide con el botón apagado; aquí también, por si la llaman sin ella: sin esto quedaba vivo con 0 clases, o «ajustado»
    // y vencido igual (revisión del dinero de lo apartado, sesión 6).
    if (pkg.expiresOn < today) {
      if (pkg.classes !== null && (input.quedan ?? 0) === 0) throw new UserFacingError('Falta darle clases.', 'quedan');
      if (expiresAfter < today) throw new UserFacingError('Falta darle días.', 'vence');
    }
    if (delta === 0 && expiresAfter === pkg.expiresOn) throw new UserFacingError('No cambiaste nada.');
    if (expiresAfter < pkg.expiresOn) {
      const ultima = await ultimaClaseDe(tx, pkg.id);
      if (ultima && ultima > expiresAfter) throw new UserFacingError(`Tiene una clase el ${dayMonth(ultima)} con ese paquete: no puede vencer antes.`, 'vence');
    }
    if (vencidasQuitadas > 0) await addMovement(tx, actor, { pkg, studentId: input.studentId, delta: -vencidasQuitadas, reason: 'ajuste', note: SIN_USAR_VENCIDO });
    if (delta !== 0) await addMovement(tx, actor, { pkg, studentId: input.studentId, delta, reason: 'ajuste', note: MOTIVO_TEXTO[input.motivo] });
    if (expiresAfter !== pkg.expiresOn) await tx.update(studentPackage).set({ expiresOn: expiresAfter }).where(eq(studentPackage.id, pkg.id));
    const filaMovida = (await acomodarFila(tx, input.studentId, today)) > 0;
    const [adj] = await tx
      .insert(packageAdjustment)
      .values({
        studentId: input.studentId, packageId: pkg.id, kind: 'ajustar', reason: input.motivo, classesDelta: delta, vencidasQuitadas,
        expiresBefore: pkg.expiresOn, expiresAfter, movimientosDespues: await movimientosDe(tx, pkg.id), filaMovida, createdBy: e.id, createdAt: now,
      })
      .returning({ id: packageAdjustment.id });
    const partes = [delta !== 0 ? `le dejó ${input.quedan} ${input.quedan === 1 ? 'clase' : 'clases'}` : null, expiresAfter !== pkg.expiresOn ? `hasta el ${dayMonth(expiresAfter)}` : null].filter(Boolean);
    await logAudit(tx, {
      actorId: e.id, action: 'alumna.ajustar', entity: 'alumna', entityId: input.studentId,
      summary: `Ajustó el paquete de ${await nombreDe(tx, input.studentId)}: ${partes.join(', ')} · ${MOTIVO_TEXTO[input.motivo]}`,
    });
    // `puedeDeshacer`: el aviso «Listo» enseña «Deshacer» solo si es true (C7).
    return { adjustmentId: adj.id, puedeDeshacer: !filaMovida, ...(await resumen(tx, input.studentId, pkg.id, today)) };
  });
}

/** Cuánto dura «Deshacer» (decisión 7; decidido por el usuario el 2026-12-07, pregunta 4). */
export const DESHACER_MINUTOS = 15;
export const CAMBIO_DESPUES = 'Su paquete cambió después (reservó, canceló o hubo otro cambio): ya no se puede deshacer.';
export const FILA_MOVIDA = 'Ese cambio movió el paquete que esperaba en fila: ya no se puede deshacer.';
export const CLASE_CANCELADA = 'El estudio canceló esa clase después: ya no se puede deshacer.';
/** «Cancelar tarde y regresar» no tiene «Deshacer» (P2-M3): deshacer solo la devolución le quitaría la clase. */
export const SIN_DESHACER_REGRESO = 'Esa clase se le regresó al cancelar su reserva: eso no se deshace.';
/** La acción de bitácora de «Cancelar tarde y regresar» (`cancelarTardeYRegresar`). */
export const CANCELAR_REGRESAR = 'reserva.cancelar_regresar';
const NO_CAMBIO = 'No encontramos ese cambio.';

/**
 * ¿Se puede deshacer este cambio? null si sí; si no, el porqué. Lo usan `deshacerCambio` y la ficha (tarea 12), para no
 * ofrecer «Deshacer» cuando va a fallar. Sin relojes de por medio: el último por `orden`, el número de movimientos y las
 * fechas.
 */
export async function porQueNoSeDeshace(
  tx: Tx,
  a: typeof packageAdjustment.$inferSelect,
  pkg: { id: string; classes: number | null; expiresOn: string },
  now: Date,
): Promise<string | null> {
  if (a.undoneAt) return 'Eso ya se deshizo.';
  // La devolución de «Cancelar tarde y regresar» es un `devolver` como cualquiera, pero no se deshace (P2-M3; revisión de
  // calidad de la tarea 9, M1). Se reconoce por su renglón en la bitácora, escrito en la misma transacción: una reserva se
  // cancela una sola vez, así que ese renglón solo puede ser de esta devolución.
  if (a.kind === 'devolver' && a.bookingId) {
    const [r] = await tx
      .select({ id: auditLog.id })
      .from(auditLog)
      .where(and(eq(auditLog.action, CANCELAR_REGRESAR), eq(auditLog.entity, 'reserva'), eq(auditLog.entityId, a.bookingId)))
      .limit(1);
    if (r) return SIN_DESHACER_REGRESO;
  }
  if (now.getTime() - a.createdAt.getTime() > DESHACER_MINUTOS * 60_000) return 'Ya pasó mucho tiempo para deshacerlo.';
  if (a.filaMovida) return FILA_MOVIDA;
  // La reserva devuelta tiene que seguir perdida: si el estudio canceló la clase, la devolución ya hace las veces de su
  // +1 (tarea 7, Step 5c) y deshacerla le quitaría la clase (revisión en xhigh, 1). Cancelar la clase bloquea a la alumna
  // antes de tocar la reserva, igual que aquí: o esto ve la reserva ya cancelada, o la cancelación ve la devolución deshecha.
  if (a.kind === 'devolver' && a.bookingId) {
    const [b] = await tx.select({ status: booking.status }).from(booking).where(eq(booking.id, a.bookingId));
    if (!b || (b.status !== 'falta' && b.status !== 'cancelada_tarde')) return CLASE_CANCELADA;
  }
  const [ultimo] = await tx
    .select({ id: packageAdjustment.id })
    .from(packageAdjustment)
    .where(and(eq(packageAdjustment.packageId, a.packageId), isNull(packageAdjustment.undoneAt)))
    .orderBy(desc(packageAdjustment.orden))
    .limit(1);
  if (ultimo?.id !== a.id || pkg.expiresOn !== a.expiresAfter) return CAMBIO_DESPUES;
  if ((await movimientosDe(tx, pkg.id)) !== a.movimientosDespues) return CAMBIO_DESPUES;
  if (a.expiresBefore < a.expiresAfter) {
    const ultima = await ultimaClaseDe(tx, pkg.id);
    if (ultima && ultima > a.expiresBefore) return `Tiene una clase el ${dayMonth(ultima)}, después del vencimiento de antes: ya no se puede deshacer.`;
  }
  if (pkg.classes !== null && (await balanceOf(tx, pkg.id)) - a.classesDelta + a.vencidasQuitadas < 0) return CAMBIO_DESPUES;
  return null;
}

/**
 * Deshace una devolución o un ajuste: escribe los movimientos contrarios (como `ajuste`, C9), regresa el vencimiento de
 * antes y lo marca. Pide el mismo permiso que el cambio (devolver con días: también el de paquete vencido). Solo si nada
 * cambió después (`porQueNoSeDeshace`).
 */
export async function deshacerCambio(db: Db, e: Equipo, input: { studentId: string; adjustmentId: string }, now: Date) {
  // Sin ninguno de los dos permisos, ni se dice si existe la alumna o el cambio.
  if (!e.permissions.has('clases.devolver') && !e.permissions.has('saldo.ajustar')) throw new UserFacingError(SIN_PERMISO);
  if (!isStudentId(input.studentId)) throw new UserFacingError(NO_ALUMNA);
  if (!isUuid(input.adjustmentId)) throw new UserFacingError(NO_CAMBIO);
  const today = studioDate(now);
  return inBookingTx(db, async (tx) => {
    await bloquear(tx, input.studentId);
    const [a] = await tx.select().from(packageAdjustment).where(and(eq(packageAdjustment.id, input.adjustmentId), eq(packageAdjustment.studentId, input.studentId)));
    if (!a) throw new UserFacingError(NO_CAMBIO);
    const actor = puede(e, a.kind === 'ajustar' ? 'saldo.ajustar' : 'clases.devolver');
    if (a.kind === 'devolver' && a.expiresAfter !== a.expiresBefore) puede(e, 'clases.devolver_vencido');
    const [pkg] = await tx.select().from(studentPackage).where(eq(studentPackage.id, a.packageId));
    const no = await porQueNoSeDeshace(tx, a, pkg, now);
    if (no) throw new UserFacingError(no);
    // C9: todo como «ajuste»: la alumna lee «El estudio ajustó tus clases», no que le regresaron una.
    // El −1 de una devolución deshecha lleva su reserva: la invariante 3 lo cuenta junto con la devolución (tarea 7, Step 3).
    if (a.classesDelta !== 0) {
      await addMovement(tx, actor, { pkg, studentId: input.studentId, delta: -a.classesDelta, reason: 'ajuste', note: SE_DESHIZO, ...(a.bookingId ? { bookingId: a.bookingId } : {}) });
    }
    if (a.vencidasQuitadas > 0) await addMovement(tx, actor, { pkg, studentId: input.studentId, delta: a.vencidasQuitadas, reason: 'ajuste', note: SE_DESHIZO });
    if (a.expiresBefore !== pkg.expiresOn) await tx.update(studentPackage).set({ expiresOn: a.expiresBefore }).where(eq(studentPackage.id, pkg.id));
    await tx.update(packageAdjustment).set({ undoneAt: now, undoneBy: e.id }).where(eq(packageAdjustment.id, a.id));
    await acomodarFila(tx, input.studentId, today);
    const que = a.kind === 'devolver' ? 'la clase que le regresó' : 'el ajuste del paquete';
    await logAudit(tx, { actorId: e.id, action: 'alumna.deshacer', entity: 'alumna', entityId: input.studentId, summary: `Deshizo ${que} a ${await nombreDe(tx, input.studentId)}` });
    return resumen(tx, input.studentId, pkg.id, today);
  });
}
