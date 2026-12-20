import { randomUUID } from 'node:crypto';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import type { Db, Tx } from '@/db';
import { booking, classSession, diaAbierto, paymentHold, waitlistEntry } from '@/db/schema';
import { cerrarLugarTx } from '@/lib/compra/lugar';
import { UserFacingError } from '@/lib/errors';
import { isUuid } from '@/lib/validation';
import { armadoHasta, aunSinClases } from './clase-extra';
import { candadoDelDia } from './class-move';
import { actorId, assertStudio, inBookingTx, type StudioActor } from './core';
import { diasAbiertos, veLaAlumna } from './dias-abiertos';
import { ponerAlDia, type PuestaAlDia } from './horario-cambio';
import { getBookingRules } from './rules';
import { YA_LO_VE_LA_SEMANA, YA_LO_VEN } from './textos-abrir';
import { addDays, isRealDate, studioDate, weekdayOf } from './time';

/*
 * Abrir días antes (D-35; plan de la 2b, decisión 5): las alumnas ven de hoy a hoy + `abreDias` y, además, los días de
 * `dia_abierto` (`veLaAlumna`). «Abrir ya» un día lo anota (con los de en medio, si se pide) y no tiene «Deshacer». «Abrir
 * ya toda la semana» anota lo que falte de lunes a domingo con un `lote`; su «Deshacer» cierra los de ese lote donde nadie
 * ha reservado ni espera lugar. Solo hasta el último día con clases armadas (lo que el reloj ya creó, `armadoHasta`). No
 * se avisa a nadie (decisión 15).
 * Candados: primero `candadoDeDias` (todo lo que anota o borra en `dia_abierto` va en fila); el «Deshacer», después, el de
 * cada día (`candadoDelDia`, en orden de fecha) y las clases de esos días (en orden de id), así nadie crea, mueve ni reserva
 * una clase de esos días mientras revisa.
 */

export const YA_SE_DESHIZO = 'Eso ya se deshizo.';

/** El candado de `dia_abierto`: va antes que el de cualquier día (`candadoDelDia`) y que cualquier fila. */
export async function candadoDeDias(tx: Tx) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${'luma:dias-abiertos'}))`);
}

/** Las fechas de `desde` a `hasta`, las dos incluidas. */
const fechasEntre = (desde: string, hasta: string) => {
  const out: string[] = [];
  for (let d = desde; d <= hasta; d = addDays(d, 1)) out.push(d);
  return out;
};

/** Anota esos días, en orden, y devuelve los que de verdad anotó. */
async function anotarDias(tx: Tx, actor: StudioActor, fechas: string[], lote: string | null, now: Date): Promise<string[]> {
  if (fechas.length === 0) return [];
  const hechos = await tx
    .insert(diaAbierto)
    .values(fechas.map((localDate) => ({ localDate, lote, por: actorId(actor), createdAt: now })))
    .onConflictDoNothing()
    .returning({ localDate: diaAbierto.localDate });
  return hechos.map((h) => h.localDate).sort();
}

/**
 * «Abrir ya» un día que las alumnas aún no ven. Con `conIntermedios`, también los de en medio (del día después del último
 * que ya ven hasta ese); los que ya estaban abiertos no se repiten. `alGuardar` corre al final, en la misma transacción:
 * ahí el panel escribe la bitácora.
 */
export async function abrirDia(
  db: Db,
  actor: StudioActor,
  input: { fecha: string; conIntermedios: boolean },
  now: Date,
  alGuardar?: (tx: Tx, r: { dias: string[] }) => Promise<void>,
): Promise<{ dias: string[] }> {
  assertStudio(actor, 'No encontramos ese día.');
  if (!isRealDate(input.fecha)) throw new UserFacingError('Revisa la fecha.');
  const today = studioDate(now);
  if (input.fecha < today) throw new UserFacingError('Ese día ya pasó.');
  return inBookingTx(db, async (tx) => {
    await candadoDeDias(tx);
    const rules = await getBookingRules(tx);
    const abiertos = await diasAbiertos(tx, today);
    if (veLaAlumna(input.fecha, today, rules, abiertos)) throw new UserFacingError(YA_LO_VEN);
    const hasta = await armadoHasta(tx);
    if (hasta === null || input.fecha > hasta) throw new UserFacingError(aunSinClases(hasta));
    const desde = input.conIntermedios === true ? addDays(today, rules.abreDias + 1) : input.fecha;
    const faltan = fechasEntre(desde, input.fecha).filter((f) => !veLaAlumna(f, today, rules, abiertos));
    const r = { dias: await anotarDias(tx, actor, faltan, null, now) };
    // Hoy no pasa (todo lo que escribe en `dia_abierto` toma `candadoDeDias`), pero sin días no hay nada que contar.
    if (r.dias.length === 0) throw new UserFacingError(YA_LO_VEN);
    await alGuardar?.(tx, r);
    return r;
  });
}

/**
 * «Abrir ya toda la semana»: anota con un mismo `lote` los días de esa semana (lunes a domingo) que las alumnas aún no ven,
 * de hoy al último día armado. `alGuardar` corre al final, en la misma transacción.
 */
export async function abrirSemana(
  db: Db,
  actor: StudioActor,
  input: { lunes: string },
  now: Date,
  alGuardar?: (tx: Tx, r: { lote: string; dias: string[] }) => Promise<void>,
): Promise<{ lote: string; dias: string[] }> {
  assertStudio(actor, 'No encontramos esa semana.');
  if (!isRealDate(input.lunes) || weekdayOf(input.lunes) !== 0) throw new UserFacingError('Revisa la semana.');
  const today = studioDate(now);
  const semana = fechasEntre(input.lunes, addDays(input.lunes, 6));
  if (semana.every((f) => f < today)) throw new UserFacingError('Esa semana ya pasó.');
  return inBookingTx(db, async (tx) => {
    await candadoDeDias(tx);
    const rules = await getBookingRules(tx);
    const abiertos = await diasAbiertos(tx, today);
    const faltan = semana.filter((f) => f >= today && !veLaAlumna(f, today, rules, abiertos));
    if (faltan.length === 0) throw new UserFacingError(YA_LO_VE_LA_SEMANA);
    const hasta = await armadoHasta(tx);
    const armados = hasta === null ? [] : faltan.filter((f) => f <= hasta);
    if (armados.length === 0) throw new UserFacingError(aunSinClases(hasta, 'Esa semana'));
    const lote = randomUUID();
    const r = { lote, dias: await anotarDias(tx, actor, armados, lote, now) };
    if (r.dias.length === 0) throw new UserFacingError(YA_LO_VE_LA_SEMANA);
    await alGuardar?.(tx, r);
    return r;
  });
}

/**
 * «Deshacer» de «Abrir ya toda la semana»: cierra los días de ese lote en los que nadie ha reservado (ninguna reserva, en
 * ningún estado) ni se ha anotado en una lista de espera; los demás se quedan abiertos y salen del lote (otro «Deshacer»
 * ya no los toca). `cerrados` son los que las alumnas dejan de ver; `siguenAbiertos`, los que se quedan y aún no verían
 * solos. Los `cerrados` se ponen al día con el horario que vale en cada uno (`ponerAlDia`, con las reglas de guardar el
 * horario: lo hecho a mano no se toca): un cambio de horario guardado mientras estaban abiertos se los saltó (caso 1 de
 * Fable de la 2b, decisión del usuario del 2026-12-08). Sin cambio de por medio, sus clases quedan como estaban. El
 * «Deshacer» nunca se traba (decisión del usuario del 2026-12-08): una hora nueva que se encimaría con una clase extra o
 * movida a mano no se crea (esa clase se queda) y sale en `horasQueNoEntraron`, por fecha y hora; un día que no se pudo
 * poner al día (por ejemplo, la coach del horario ya no está en el equipo) se cierra igual, se queda como estaba y sale en
 * `diasSinPonerAlDia` con su motivo. La pantalla puede decir «El lun 28 dic no entró la clase de las 8:30 PM del horario:
 * se encimaba con otra.» y «El lun 28 dic se quedó con el horario de antes (motivo); revísalo en Clases.». No toma
 * `luma:horario` (ver `bloquearFechas`). `alGuardar` corre al final, en la misma transacción, con el lunes de esa semana
 * y lo que hizo la puesta al día (`puestaAlDia`), para la bitácora.
 */
export async function deshacerSemana(
  db: Db,
  actor: StudioActor,
  input: { lote: string },
  now: Date,
  alGuardar?: (tx: Tx, r: { lunes: string; cerrados: string[]; siguenAbiertos: string[]; puestaAlDia: PuestaAlDia }) => Promise<void>,
): Promise<{ cerrados: string[]; siguenAbiertos: string[] } & Omit<PuestaAlDia, 'resumen'>> {
  assertStudio(actor, 'No encontramos esa semana.');
  if (!isUuid(input.lote)) throw new UserFacingError(YA_SE_DESHIZO);
  return inBookingTx(db, async (tx) => {
    await candadoDeDias(tx);
    const fechas = (await tx.select({ localDate: diaAbierto.localDate }).from(diaAbierto).where(eq(diaAbierto.lote, input.lote)).orderBy(asc(diaAbierto.localDate))).map(
      (f) => f.localDate,
    );
    if (fechas.length === 0) throw new UserFacingError(YA_SE_DESHIZO);
    // Primero los candados y las clases; solo después se revisa y se cierra. Quien reserva bloquea la clase y luego lee
    // `diasAbiertos` (`dias-abiertos.ts`): con las clases bloqueadas aquí, una reserva o una anotación a la vez espera, y o
    // ya está (y el día se queda) o llega cuando el día ya cerró. Con el candado de cada día nadie abre ahí otra clase.
    // Las clases se leen y se bloquean en una sola consulta, en orden de id (como `lockClasses`): una clase extra que se
    // deshace a la vez (`deshacerClaseExtra` solo bloquea su clase) se salta en lugar de tumbar el «Deshacer».
    for (const f of fechas) await candadoDelDia(tx, f);
    const clases = await tx
      .select({ id: classSession.id, localDate: classSession.localDate })
      .from(classSession)
      .where(inArray(classSession.localDate, fechas))
      .orderBy(asc(classSession.id))
      .for('no key update');
    const ids = clases.map((c) => c.id);
    const conReserva = ids.length > 0 ? await tx.selectDistinct({ classId: booking.classId }).from(booking).where(inArray(booking.classId, ids)) : [];
    const conEspera = ids.length > 0 ? await tx.selectDistinct({ classId: waitlistEntry.classId }).from(waitlistEntry).where(inArray(waitlistEntry.classId, ids)) : [];
    const tocadas = new Set([...conReserva, ...conEspera].map((r) => r.classId));
    const tocados = new Set(clases.filter((c) => tocadas.has(c.id)).map((c) => c.localDate));
    const quedan = fechas.filter((f) => tocados.has(f));
    const quitar = fechas.filter((f) => !tocados.has(f));
    if (quitar.length > 0) await tx.delete(diaAbierto).where(and(eq(diaAbierto.lote, input.lote), inArray(diaAbierto.localDate, quitar)));
    if (quedan.length > 0) await tx.update(diaAbierto).set({ lote: null }).where(and(eq(diaAbierto.lote, input.lote), inArray(diaAbierto.localDate, quedan)));
    // Solo cuentan los que sin este lote las alumnas no verían (ni ya pasaron ni entraron solos a su semana).
    const today = studioDate(now);
    const rules = await getBookingRules(tx);
    const soloPorElLote = (f: string) => !veLaAlumna(f, today, rules, new Set());
    const cerrados = quitar.filter(soloPorElLote);
    // Un lugar apartado mientras pagan no deja abierto su día: «Deshacer» lo trata como cancelar la clase (respuesta del
    // usuario a la pregunta 5 del plan del 3b, 2026-12-19). En los días que las alumnas dejan de ver (`cerrados`), cada
    // lugar apartado pasa a `soltado` con `clase_cancelada`, como en `cancelClassInTx`: ahí no se ofrece porque la clase
    // sale del horario, y aquí esa clase tampoco tiene fila (cualquier entrada de lista de espera deja su día abierto,
    // arriba). Un día que sale del lote pero ella sigue viendo (ya entró a su semana) no se cierra: su lugar se queda. La
    // compra sigue abierta y su pantalla dice por qué (spec 3b §5.7). Las clases ya están bloqueadas arriba, en orden de
    // id: apartar (que bloquea la clase primero) ya terminó o espera a que esto se guarde.
    const cierran = new Set(cerrados);
    const deDiasQueCierran = clases.filter((c) => cierran.has(c.localDate)).map((c) => c.id);
    const apartados =
      deDiasQueCierran.length === 0
        ? []
        : await tx
            .select({ id: paymentHold.id })
            .from(paymentHold)
            .where(and(inArray(paymentHold.classId, deDiasQueCierran), eq(paymentHold.status, 'apartado')))
            .orderBy(asc(paymentHold.id))
            .for('no key update');
    for (const h of apartados) await cerrarLugarTx(tx, h.id, { status: 'soltado', reason: 'clase_cancelada', ofrecer: false }, now);
    // Ya con los candados de esos días y sus clases tomados arriba (`ponerAlDia` los vuelve a pedir: no cambia nada).
    const puestaAlDia = await ponerAlDia(tx, actor, cerrados, now);
    puestaAlDia.horasQueNoEntraron.sort((a, b) => a.fecha.localeCompare(b.fecha) || a.hora.localeCompare(b.hora));
    const r = { lunes: addDays(fechas[0], -weekdayOf(fechas[0])), cerrados, siguenAbiertos: quedan.filter(soloPorElLote), puestaAlDia };
    await alGuardar?.(tx, r);
    return { cerrados, siguenAbiertos: r.siguenAbiertos, horasQueNoEntraron: puestaAlDia.horasQueNoEntraron, diasSinPonerAlDia: puestaAlDia.diasSinPonerAlDia };
  });
}
