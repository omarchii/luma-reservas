import { eq, inArray, sql } from 'drizzle-orm';
import type { Db, Tx } from '@/db';
import { acuityImportBooking, acuityImportPackage, acuityImportRun, acuityImportStudent, classSession, student, studentPackage } from '@/db/schema';
import { assertNotBooked, insertBooking } from '@/lib/booking/book';
import { generateSessions } from '@/lib/booking/clock';
import { inBookingTx, loadPackages, lockClasses, lockStudent, usedThatDay, type ClassRow } from '@/lib/booking/core';
import { pickPackage } from '@/lib/booking/decide';
import { closeOwnEntries, offerFreePlaces, reformerForStudent, retryOffers } from '@/lib/booking/offers';
import { darPaqueteTx } from '@/lib/booking/packages';
import { studioDate, studioTime, timeLabel } from '@/lib/booking/time';
import { nuevoIdAlumna } from '@/lib/equipo/alumna-datos';
import { UserFacingError, isUniqueViolation } from '@/lib/errors';
import { diaDeMes } from '@/lib/fechas-es';
import { readState, writeState } from '@/lib/system-state';
import { cuadrar } from './cuadre';
import { ErrorAcuity } from './errores';
import type { DatosAcuity } from './formato';
import { fotoDeLaBase, type FotoBase } from './foto';
import { comoResolverPendientes } from './pendientes';
import { ACUITY_DESCUENTA_AL_RESERVAR, type PaquetePlan } from './paquetes';
import { armarPlan, celularesDeLosDatos, correosDeLosDatos, type Plan, type ReservaPlan } from './plan';

/**
 * La corrida real de la importación (spec §10.2 y §16; plan, T9 y apéndice R): todo en **una sola transacción**. Crea a
 * las alumnas, les da sus paquetes con su saldo y mete sus reservas, sin avisarles ni cobrar. Antes de confirmar cuadra
 * (§10.3): si un solo saldo no es el esperado, se deshace todo. Ninguna alumna pierde ni gana una clase.
 *
 * El orden es el de la app (clase, luego alumna), para no trabarse con una reserva que llegue a la vez:
 * 1. el candado del horario y, ya con él, «esta corrida ya se aplicó» (R17); las clases que faltan;
 * 2. las clases de **todas** las reservas del plan previo que tienen clase, entren o no (`lockClasses`): así ninguna
 *    del plan final se bloquea tarde, después de las alumnas (si una que entra no quedó bloqueada, `ErrorAcuity`);
 *    luego cada alumna existente (`lockStudent`; su error sale como `ErrorAcuity`, R12); ya con los candados, el plan
 *    otra vez con la base de ese momento, que debe dar el mismo `hash` que el seco;
 * 3. escribir: la corrida, las alumnas, los paquetes, las reservas y el rastro;
 * 4. la lista de espera de cada clase tocada, una vez por clase, al final (R25);
 * 5. cuadrar.
 *
 * Los ganchos de prueba van en un quinto parámetro aparte (`GanchosDePrueba`), nunca en las opciones: un script que
 * esparza sus opciones no puede activarlos.
 */

export type ResultadoAplicar = { runId: string; creadas: number; existentes: number; paquetes: number; entraron: number; noEntraron: number };

export type OpcionesAplicar = {
  corte: string;
  exportHora: string | null;
  planHash: string;
  /** El plan del seco (`plan.json`): para decir qué cambió si el `hash` ya no es el mismo. */
  planSeco: Plan;
  /**
   * La fórmula del saldo esperado ([ABIERTO-4]); por omisión, `ACUITY_DESCUENTA_AL_RESERVAR`. Debe ser la misma con que
   * se armó el plan del seco: la corrida vuelve a armar el plan con ella y, si las clases cambian, el `hash` no es el mismo.
   */
  descuentaAlReservar?: boolean;
  /** La carpeta de datos (`--datos`): si la corrida ya se aplicó, para decir dónde buscar su `aplicado-<hora>.md`. */
  carpeta?: string;
};

/** Solo pruebas: lo que la corrida de producción nunca recibe. */
export type GanchosDePrueba = {
  /** R22: lanza un error después de meter la reserva número `fallarEn` (desde 1). */
  fallarEn?: number;
  /** Le suma 1 al saldo esperado del primer paquete de clases, para ver que el cuadre lo detiene. */
  alterarCuadre?: boolean;
  /** Le suma 1 a las clases del primer paquete de clases al darlo, y su saldo esperado sale de esas clases (un cálculo mal hecho). */
  alterarClases?: boolean;
  /** Postgres real: corre con las clases ya bloqueadas y antes de bloquear a las alumnas. */
  entreCandados?: () => Promise<void>;
  /** Postgres real: corre ya con todos los candados tomados, antes de volver a armar el plan. */
  conLosCandados?: () => Promise<void>;
  /** Corre dentro de la transacción, justo antes de cuadrar. */
  antesDelCuadre?: (tx: Tx, runId: string) => Promise<void>;
};

/** La última fecha de las reservas desde el corte (hasta ahí lee la foto); el corte si no hay ninguna. */
export function ultimaFecha(datos: DatosAcuity, corte: string): string {
  return datos.reservas.reduce((max, r) => (!r.cancelada && r.fecha > max ? r.fecha : max), corte);
}

/**
 * El saldo con que debe quedar un paquete traído ([ABIERTO-4], decisión del usuario del 2026-12-20: las dos fórmulas,
 * cada una con su prueba, y las elige `ACUITY_DESCUENTA_AL_RESERVAR`, o `descuentaAlReservar` en las opciones).
 * - Acuity descuenta al reservar (`true`): `R` + las reservas con su código que no entraron, incluidas las de
 *   `codigo_ajeno` (Acuity se las descontó a la dueña) y sin las de `ya_paso` (R3, R4, R14). Es lo mismo que «sus clases
 *   menos las que entraron», porque `clases = R + N − yaPaso`.
 * - Acuity no descuenta al reservar (`false`): sus clases (`R`, menos las que ya pasaron) menos las que entraron.
 * Un Ilimitado da 0 en los dos casos.
 */
export function saldoEsperado(paquete: PaquetePlan, reservas: readonly ReservaPlan[], descuentaAlReservar: boolean): number {
  if (paquete.clases === null) return 0;
  const suyas = reservas.filter((r) => r.codigo === paquete.codigo);
  if (descuentaAlReservar) return (paquete.restantes ?? 0) + suyas.filter((r) => !r.entra && r.motivo !== 'ya_paso').length;
  return paquete.clases - suyas.filter((r) => r.entra).length;
}

const quePasa = (r: ReservaPlan) => (r.entra ? 'entraba' : `no entraba (${r.motivo})`);
const ahoraQuePasa = (r: ReservaPlan) => (r.entra ? 'entra' : `no entra (${r.motivo})`);

/** Lo que cambió entre el plan del seco y el de ahora, en frases para el usuario. */
export function diferenciaDePlanes(seco: Plan, ahora: Plan): string[] {
  const out: string[] = [];
  if (seco.corte !== ahora.corte) out.push(`El corte era ${seco.corte} y ahora es ${ahora.corte}`);
  if (seco.exportHora !== ahora.exportHora) out.push(`La hora del export era ${seco.exportHora ?? 'ninguna'} y ahora es ${ahora.exportHora ?? 'ninguna'}`);

  const alumnasAntes = new Map(seco.alumnas.map((a) => [a.correo, a]));
  const alumnasAhora = new Map(ahora.alumnas.map((a) => [a.correo, a]));
  for (const correo of [...new Set([...alumnasAntes.keys(), ...alumnasAhora.keys()])].sort()) {
    const a = alumnasAntes.get(correo);
    const b = alumnasAhora.get(correo);
    if (!b) out.push(`La alumna ${correo} ya no se trae`);
    else if (!a) out.push(`La alumna ${correo} ahora sí se trae`);
    else if ((a.existente?.id ?? null) !== (b.existente?.id ?? null)) {
      out.push(b.existente ? `La alumna ${correo} ya tiene cuenta en LÜMA (se creó después del seco)` : `La cuenta de ${correo} ya no está en LÜMA`);
    } else if (a.nombre !== b.nombre || a.apellido !== b.apellido || a.telefono !== b.telefono) out.push(`Cambiaron los datos de ${correo}`);
  }

  const paquetesAntes = new Map(seco.paquetes.map((p) => [p.codigo, p]));
  const paquetesAhora = new Map(ahora.paquetes.map((p) => [p.codigo, p]));
  for (const codigo of [...new Set([...paquetesAntes.keys(), ...paquetesAhora.keys()])].sort()) {
    const a = paquetesAntes.get(codigo);
    const b = paquetesAhora.get(codigo);
    if (!b) out.push(`El paquete ${codigo} ya no se trae`);
    else if (!a) out.push(`El paquete ${codigo} ahora sí se trae`);
    else if (a.correo !== b.correo || a.clases !== b.clases || a.startsOn !== b.startsOn || a.expiresOn !== b.expiresOn || a.tipo.key !== b.tipo.key || a.yaPaso !== b.yaPaso) {
      out.push(`El paquete ${codigo} de ${b.correo} cambió: ${a.clases ?? 'ilimitado'} clases del ${a.startsOn} al ${a.expiresOn}, ahora ${b.clases ?? 'ilimitado'} del ${b.startsOn} al ${b.expiresOn}`);
    }
  }

  const reservasAntes = new Map(seco.reservas.map((r) => [r.idAcuity, r]));
  const reservasAhora = new Map(ahora.reservas.map((r) => [r.idAcuity, r]));
  for (const id of [...new Set([...reservasAntes.keys(), ...reservasAhora.keys()])].sort()) {
    const a = reservasAntes.get(id);
    const b = reservasAhora.get(id);
    if (!b) out.push(`La reserva ${id} ya no está en el plan`);
    else if (!a) out.push(`La reserva ${id} de ${b.correo} (${b.fecha} ${b.hora}) es nueva en el plan`);
    else if (a.entra !== b.entra || a.motivo !== b.motivo || a.codigo !== b.codigo || a.claseKey !== b.claseKey || a.correo !== b.correo) {
      out.push(`La reserva ${id} de ${b.correo} (${b.fecha} ${b.hora}): ${quePasa(a)}, ahora ${ahoraQuePasa(b)}`);
    }
  }
  if (out.length === 0) out.push('Cambió algo que no se pudo nombrar: vuelve a correr el seco');
  return out;
}

/** Un error de la app (que lee la alumna) dicho para el usuario, con qué se estaba haciendo. */
function comoErrorAcuity<T>(que: string, fn: () => Promise<T>): Promise<T> {
  return fn().catch((err: unknown) => {
    if (err instanceof UserFacingError) throw new ErrorAcuity([`${que}: ${err.message}`]);
    throw err;
  });
}

export async function aplicarPlan(db: Db, datos: DatosAcuity, o: OpcionesAplicar, now: Date, prueba: GanchosDePrueba = {}): Promise<ResultadoAplicar> {
  const descuenta = o.descuentaAlReservar ?? ACUITY_DESCUENTA_AL_RESERVAR;
  const opciones = { corte: o.corte, exportHora: o.exportHora, descuentaAlReservar: descuenta };
  const correos = correosDeLosDatos(datos);
  const hasta = ultimaFecha(datos, o.corte);
  const foto = (tx: Tx) => fotoDeLaBase(tx, correos, o.corte, hasta, now, celularesDeLosDatos(datos));

  return inBookingTx(db, async (tx) => {
    // 1. El candado del horario y, ya con él, la corrida repetida (R17). Luego las clases que faltan (§7.5).
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('luma:horario'))`);
    const [ya] = await tx.select({ id: acuityImportRun.id, appliedAt: acuityImportRun.appliedAt }).from(acuityImportRun).where(eq(acuityImportRun.planHash, o.planHash));
    if (ya) {
      // `aplicado-<hora>.md` lleva la hora de `appliedAt` (el mismo `now` con que el comando nombra el archivo).
      const dia = studioDate(ya.appliedAt);
      const hora = studioTime(ya.appliedAt);
      throw new ErrorAcuity([
        `Esta corrida ya se aplicó el ${diaDeMes(dia)} a las ${timeLabel(hora)} (hora de Cancún): corrida ${ya.id}.`,
        `Su resultado es aplicado-${dia.replaceAll('-', '')}-${hora.replace(':', '')}.md, dentro del informe-… con que se aplicó${o.carpeta ? `, en ${o.carpeta}` : ''}.`,
        `Para cuadrarla: pnpm acuity:cuadre --corrida ${ya.id}. No la vuelvas a correr.`,
      ]);
    }
    const previa = armarPlan(datos, await foto(tx), opciones);
    if (previa.clasesQueFaltan) {
      await generateSessions(tx, now, previa.clasesQueFaltan);
      const antes = await readState<string>(tx, 'reservas.clases_hasta');
      if (antes === null || antes < previa.clasesQueFaltan.hasta) await writeState(tx, 'reservas.clases_hasta', previa.clasesQueFaltan.hasta);
    }

    // 2. Candados: las clases de todas las reservas del plan previo (de menor a mayor id), luego las alumnas existentes;
    // después, la foto que manda.
    const claves = [...new Set(previa.reservas.map((r) => r.claseKey))];
    const clasesBloqueadas = claves.length === 0
      ? new Map<string, ClassRow>()
      : await lockClasses(
          tx,
          (await tx.select({ id: classSession.id }).from(classSession).where(inArray(classSession.startsAt, claves.map((k) => new Date(k))))).map((c) => c.id),
        );
    await prueba.entreCandados?.();
    const existentes = previa.alumnas.flatMap((a) => (a.existente ? [{ id: a.existente.id, correo: a.correo }] : [])).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    for (const e of existentes) {
      await comoErrorAcuity(`La cuenta de ${e.correo} ya no se puede usar (¿se desactivó después del seco?); reactívala en la base o márcala no_traer en decisiones.csv, y vuelve a correr el seco`, () => lockStudent(tx, e.id));
    }
    await prueba.conLosCandados?.();
    const fotoFinal = await foto(tx);
    const plan = armarPlan(datos, fotoFinal, opciones);
    if (plan.pendientes.length > 0) {
      const n = plan.pendientes.length;
      throw new ErrorAcuity([`Hay ${n} ${n === 1 ? 'pendiente' : 'pendientes'}: ${comoResolverPendientes(plan.pendientes)}.`]);
    }
    if (plan.hash !== o.planHash) throw new ErrorAcuity(['El plan cambió desde el seco:', ...diferenciaDePlanes(o.planSeco, plan)]);

    // 3. Escribir. La corrida, con la fórmula del saldo que se usó (para el cuadre suelto).
    const [run] = await tx
      .insert(acuityImportRun)
      .values({
        planHash: plan.hash, corte: plan.corte, exportAt: plan.exportHora ? new Date(plan.exportHora) : null, appliedAt: now,
        conteos: { ...plan.conteos, descuenta_al_reservar: descuenta ? 1 : 0 },
      })
      .returning({ id: acuityImportRun.id });

    // Las alumnas, en el orden del plan.
    const idPorCorreo = new Map<string, string>();
    let creadas = 0;
    for (const a of plan.alumnas) {
      let id: string;
      if (a.existente) {
        id = a.existente.id; // ya bloqueada; a una existente no se le cambia ni el nombre ni el teléfono
      } else {
        id = nuevoIdAlumna();
        try {
          await tx.insert(student).values({ id, name: a.nombre, lastName: a.apellido, email: a.correo, phone: a.telefono, emailVerified: false, createdAt: now, updatedAt: now });
        } catch (err) {
          if (isUniqueViolation(err)) throw new ErrorAcuity([`Ya existe una cuenta con el correo ${a.correo} (se creó después del seco): vuelve a correr el seco`]);
          throw err;
        }
        await lockStudent(tx, id);
        creadas++;
      }
      if ([...idPorCorreo.values()].includes(id)) throw new ErrorAcuity([`Dos correos del plan dan la misma cuenta de LÜMA (${a.correo}): revisar decisiones.csv`]);
      idPorCorreo.set(a.correo, id);
      await tx.insert(acuityImportStudent).values({ runId: run.id, studentId: id, email: a.correo, created: !a.existente });
    }

    // Los paquetes, con su saldo esperado.
    const paquetePorCodigo = new Map<string, { id: string; studentId: string }>();
    let alterado = !prueba.alterarCuadre;
    let clasesAlteradas = !prueba.alterarClases;
    for (const plano of plan.paquetes) {
      let p = plano;
      if (!clasesAlteradas && p.clases !== null) {
        p = { ...p, clases: p.clases + 1 };
        clasesAlteradas = true;
      }
      const studentId = idPorCorreo.get(p.correo);
      if (!studentId) throw new ErrorAcuity([`El paquete ${p.codigo} es de ${p.correo}, que no está entre las alumnas del plan`]);
      const { id } = await comoErrorAcuity(`No se pudo dar el paquete ${p.codigo} a ${p.correo}`, () =>
        darPaqueteTx(
          tx,
          { kind: 'sistema' },
          { studentId, copia: { typeId: p.tipo.id, name: p.nombre, classes: p.clases, validityDays: p.validityDays, isTrial: p.tipo.isTrial }, origin: 'script', startsOn: p.startsOn },
          now,
        ),
      );
      const [dado] = await tx.select({ startsOn: studentPackage.startsOn, expiresOn: studentPackage.expiresOn }).from(studentPackage).where(eq(studentPackage.id, id));
      if (dado.startsOn !== p.startsOn || dado.expiresOn !== p.expiresOn) {
        throw new ErrorAcuity([`El paquete ${p.codigo} de ${p.correo} quedó del ${dado.startsOn} al ${dado.expiresOn}, y el plan decía del ${p.startsOn} al ${p.expiresOn}`]);
      }
      let esperado = saldoEsperado(p, plan.reservas, descuenta);
      if (!alterado && p.clases !== null) {
        esperado += 1;
        alterado = true;
      }
      await tx.insert(acuityImportPackage).values({
        runId: run.id, packageId: id, code: p.codigo, product: p.producto, remaining: p.restantes,
        bookingsFromCut: p.reservasDesdeCorte, expectedBalance: esperado, acuityExpiresOn: p.venceAcuity,
      });
      paquetePorCodigo.set(p.codigo, { id, studentId });
    }

    // Las reservas que entran, en orden de hora, sobre el paquete de su código (R21, decisión del 2026-12-20).
    const reglas = fotoFinal.reglas;
    const entran = plan.reservas.filter((r) => r.entra).sort((a, b) => (a.claseKey < b.claseKey ? -1 : a.claseKey > b.claseKey ? 1 : a.idAcuity < b.idAcuity ? -1 : 1));
    const espera = new Map<string, { cls: ClassRow; liberado: boolean }>(); // clase → si alguna soltó otro reformer
    let metidas = 0;
    for (const r of entran) {
      const que = `La reserva ${r.idAcuity} de ${r.correo} (${r.fecha} ${r.horaLuma})`;
      const classId = fotoFinal.clases.get(r.claseKey)?.classId;
      const paquete = r.codigo === null ? undefined : paquetePorCodigo.get(r.codigo);
      const studentId = idPorCorreo.get(r.correo);
      if (!classId || !paquete || !studentId) throw new ErrorAcuity([`${que} no tiene su clase, su paquete o su cuenta`]);
      const cls = clasesBloqueadas.get(classId);
      // Bloquearla aquí sería tarde, después de las alumnas (otro orden que el de la app): mejor no seguir.
      if (!cls) throw new ErrorAcuity([`${que}: su clase no quedó bloqueada antes que las alumnas; vuelve a correr el seco`]);
      const bookingId = await comoErrorAcuity(`${que} no se pudo meter`, async () => {
        await assertNotBooked(tx, studentId, cls.id);
        const pkg = (await loadPackages(tx, studentId)).find((x) => x.id === paquete.id);
        const elegido = pkg ? pickPackage([pkg], cls.localDate, await usedThatDay(tx, studentId, cls.localDate, reglas), reglas) : null;
        if (!elegido) throw new ErrorAcuity([`${que}: su paquete ${r.codigo} no le alcanza ese día, y el plan decía que sí`]);
        const reformer = await reformerForStudent(tx, cls.id, studentId, undefined, now);
        const hecha = await insertBooking(tx, { kind: 'sistema' }, { studentId, cls, reformer, pkg: elegido, reason: 'reserva', rules: reglas, now, avisar: false });
        // R25: sale de su fila de esa clase; la lista de espera se vuelve a mover al final, una vez por clase.
        const held = await closeOwnEntries(tx, studentId, cls.id, now);
        if (held) {
          const e = espera.get(cls.id) ?? { cls, liberado: false };
          e.liberado ||= held !== reformer.id;
          espera.set(cls.id, e);
        }
        return hecha.bookingId;
      });
      metidas++;
      if (prueba.fallarEn === metidas) throw new Error(`Falla de prueba en la reserva ${metidas}`);
      await tx.insert(acuityImportBooking).values({ runId: run.id, acuityId: r.idAcuity, studentId, packageId: paquete.id, bookingId, outcome: 'entro', reason: null });
    }

    // Las que no entran: su rastro, con la cuenta si la hay (solo `sin_pago` puede ir sin ella) y su paquete si lo hay.
    const noTraidas = new Map(plan.noTraidas.map((n) => [n.correo, n.existente?.id ?? null]));
    for (const r of plan.reservas.filter((x) => !x.entra)) {
      const studentId = idPorCorreo.get(r.correo) ?? noTraidas.get(r.correo) ?? cuentaEnLaFoto(fotoFinal, r.correo);
      if (studentId === null && r.motivo !== 'sin_pago' && r.motivo !== 'cuenta_no_traida') {
        throw new ErrorAcuity([`La reserva ${r.idAcuity} de ${r.correo} no entra (${r.motivo}) y no tiene cuenta que anotar`]);
      }
      const packageId = r.codigo === null ? null : paquetePorCodigo.get(r.codigo)?.id ?? null;
      await tx.insert(acuityImportBooking).values({ runId: run.id, acuityId: r.idAcuity, studentId, packageId, bookingId: null, outcome: 'no_entro', reason: r.motivo });
    }

    // 4. La lista de espera de cada clase donde alguien soltó su lugar apartado, una vez y al final (R25, como `bookTx`).
    for (const { cls, liberado } of espera.values()) await (liberado ? offerFreePlaces : retryOffers)(tx, cls, reglas, now);

    // 5. Cuadrar dentro de la misma transacción: si algo no cuadra, se deshace todo.
    await prueba.antesDelCuadre?.(tx, run.id);
    const fallas = await cuadrar(tx, run.id, now, { dentroDeLaCorrida: true, clasesDelPlan: new Map(plan.reservas.map((r) => [r.idAcuity, r.claseKey])) });
    if (fallas.length > 0) throw new ErrorAcuity(['No cuadra:', ...fallas]);

    return {
      runId: run.id,
      creadas,
      existentes: plan.alumnas.length - creadas,
      paquetes: plan.paquetes.length,
      entraron: entran.length,
      noEntraron: plan.reservas.length - entran.length,
    };
  });
}

/** La cuenta de LÜMA con ese correo, si la foto la vio (una `sin_pago` de alguien que ya tiene cuenta). */
const cuentaEnLaFoto = (foto: FotoBase, correo: string): string | null => foto.existentes.get(correo)?.id ?? null;
