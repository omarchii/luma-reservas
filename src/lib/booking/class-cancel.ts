import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import type { Db, Tx } from '@/db';
import { booking, classSession, packageAdjustment, waitlistEntry } from '@/db/schema';
import { VERSION_DATOS } from '@/lib/avisos/datos';
import { apartadosDeClase, cerrarLugarTx } from '@/lib/compra/lugar';
import { avisarCoach } from '@/lib/equipo/avisos-coach';
import { UserFacingError } from '@/lib/errors';
import { candadoDelDia } from './class-move';
import { SIN_MARCA, actorId, addMovement, assertStudio, claseDelAviso, classLabel, inBookingTx, lockClass, lockClasses, lockStudentRow, notifyStudent, packageOf, type ClassRow, type StudioActor } from './core';
import { quitarMetasQueYaNoTiene } from './attendance';
import { alCancelarLaClase } from './decide';
import { acomodarFila } from './fila';
import { mensajeDelEstudio, notices } from './notices';
import { getBookingRules } from './rules';
import { isRealDate, studioDate, studioTime } from './time';
import { turnoDe } from './turno';

/**
 * Cómo se canceló una clase (`class_session.cancel_origen`, plan de la 2b): sola (`clase`), al cerrar el día, la mañana
 * o la tarde, o porque un horario nuevo la quitó (`horario`, tarea 12). Las canceladas de antes lo traen vacío y cuentan
 * como canceladas solas. «Volver a abrir» solo abre las de un cierre (`dia`, `manana`, `tarde`).
 */
export type CancelOrigen = 'clase' | 'dia' | 'manana' | 'tarde' | 'horario';
/** Qué parte de un día se cierra o se vuelve a abrir. La mañana y la tarde se parten a las 14:00 (`turnoDe`). */
export type ParteDelDia = 'dia' | 'manana' | 'tarde';
export const PARTES: readonly ParteDelDia[] = ['dia', 'manana', 'tarde'];
/** Si una clase cae en esa parte del día, con su hora de ahora (una movida cuenta donde quedó). */
export const enLaParte = (parte: ParteDelDia, startsAt: Date) => parte === 'dia' || turnoDe(studioTime(startsAt)) === parte;
export const PARTE_NO_VALE = 'Revisa qué parte del día.';

/**
 * El estudio cancela una clase (regla 10): todas sus reservas en pie regresan a su paquete, sin importar cuánto
 * falte (en el Ilimitado queda libre el día), su lista de espera se cierra sin avisos de tiempo y se avisa a cada
 * alumna que tenía lugar. A la que ya la había cancelado tarde se le regresa lo que le costó, y se le avisa (duda 3
 * de Fable, decidido por el usuario el 2026-12-04). A cada alumna que le regresó una clase se le acomoda la fila
 * (regla 1, revisión C2).
 * La pantalla llega en la 2B. Solo el equipo o el sistema: una alumna nunca cancela una clase.
 * `alGuardar` corre al final, en la misma transacción y con la clase bloqueada (la fila de antes de cancelarla): ahí el
 * panel escribe la bitácora. Si falla, no se cancela nada.
 * Una clase que no se dio se cancela también ya terminada, aunque el reloj ya la haya cerrado, hasta que acaba ese día de
 * Cancún (decisión del usuario, 2026-12-06; casos de Fable del panel, 1): regresa la clase a todas, también a las que el
 * reloj ya pasó a tomada o falta. Al día siguiente, «Esta clase ya terminó.».
 * `reason` es lo que el equipo escribió para las alumnas («Qué les decimos»): va en su aviso. Regresa cuántas reservas
 * regresaron y a cuántas alumnas distintas se avisó (una canceló tarde sin que le costara: no se le avisa).
 * `soloSinEmpezar`: «Cancelar toda la clase» desde el Inicio (crítica 1, F9) no cancela una que ya empezó
 * (`CLASE_YA_EMPEZO`); Clases no lo pasa y sigue cancelando el mismo día la que ya empezó o terminó.
 */
export async function cancelClass(
  db: Db,
  actor: StudioActor,
  input: { classId: string; reason?: string; soloSinEmpezar?: boolean },
  now: Date,
  alGuardar?: (tx: Tx, cls: ClassRow) => Promise<void>,
): Promise<{ returned: number; avisadas: number }> {
  assertStudio(actor, 'No encontramos esa clase.');
  return inBookingTx(db, async (tx) => {
    const cls = await lockClass(tx, input.classId);
    if (cls.status !== 'programada') throw new UserFacingError('Esta clase ya estaba cancelada.');
    // Desde el Inicio (F9), solo las que aún no empiezan, aunque la hoja se abriera antes (decisión del usuario, 2026-12-16).
    // Se ve con la clase ya bloqueada, la misma fila con la que se decide todo lo demás. Clases no lo pide.
    if (input.soloSinEmpezar && now.getTime() >= cls.startsAt.getTime()) throw new UserFacingError(CLASE_YA_EMPEZO);
    // Durante la clase sí se puede; ya terminada (aunque el reloj todavía no la cierre, o ya la cerró), solo ese mismo día.
    const terminada = cls.closedAt !== null || now.getTime() >= cls.startsAt.getTime() + cls.durationMinutes * 60_000;
    if (terminada && studioDate(now) !== cls.localDate) throw new UserFacingError('Esta clase ya terminó.');
    const r = await cancelClassInTx(tx, actor, cls, input.reason, now, 'clase');
    await alGuardar?.(tx, cls);
    return { returned: r.returned, avisadas: r.avisadas.length };
  });
}

/**
 * El cuerpo de `cancelClass` (regla 10), ya con la clase bloqueada y revisada (en pie; terminada, solo ese mismo día).
 * Lo usan `cancelClass` (`clase`), `closeDay` (la parte que se cerró) y el horario de siempre (`horario`, tarea 12): quien
 * llama bloquea antes las clases y revisa. Las reservas que el reloj ya pasó a tomada o falta (una clase que no se dio:
 * casos de Fable del panel, 1) regresan igual que las en pie. Guarda quién la canceló (null si fue el sistema) y cómo,
 * para pintarla en la semana y para volver a abrir. `reason` se guarda y va en el aviso de las alumnas, menos si la quitó un
 * horario nuevo: ese motivo no lo escribió nadie para ellas. `avisadas`: las alumnas a las que se avisó, cada una una vez.
 */
export async function cancelClassInTx(
  tx: Tx,
  actor: StudioActor,
  cls: ClassRow,
  reason: string | undefined,
  now: Date,
  origen: CancelOrigen,
): Promise<{ returned: number; avisadas: string[] }> {
  const mensaje = origen === 'horario' ? undefined : reason;
  // La clase y sus reservas en pie llevan el mismo `now`: `src/lib/equipo/dia.ts` (`teniaAlCancelar`) cuenta cuántas tenía
  // una clase cancelada por `booking.cancelled_at = class_session.cancelled_at`. Con otra hora, esa cuenta sale en 0.
  await tx
    .update(classSession)
    .set({ status: 'cancelada', cancelledAt: now, cancelReason: reason?.trim() || null, cancelledBy: actorId(actor), cancelOrigen: origen })
    .where(eq(classSession.id, cls.id));
  const label = await classLabel(tx, cls);
  const clase = await claseDelAviso(tx, cls);
  const mensajeEnUnRenglon = mensajeDelEstudio(mensaje);
  const rows = await tx
    .select()
    .from(booking)
    .where(and(eq(booking.classId, cls.id), inArray(booking.status, ['reservada', 'tomada', 'falta'])))
    .for('no key update');
  // Las que ella ya había cancelado tarde (duda 3 de Fable, decidido por el usuario el 2026-12-04): la clase no se da,
  // así que se le regresa lo que le costó cancelarla tarde. Con clases, la clase a su paquete (+1, como las en pie;
  // también si el paquete ya venció o está en pausa: el saldo es siempre sus clases menos las gastadas). Con Ilimitado,
  // el día: deja de contar para el tope del día, diga lo que diga `ilimitadoTardeGastaDia`. Quedan como las que canceló
  // el estudio (`cancelada`), así ningún contador la ve gastada; la hora en que la canceló ella se queda.
  const tarde = await tx
    .select()
    .from(booking)
    .where(and(eq(booking.classId, cls.id), eq(booking.status, 'cancelada_tarde')))
    .for('no key update');
  // Cada alumna se bloquea antes de tocar nada suyo, en el orden de siempre (clases, luego alumnas, estas por id; dos
  // cancelaciones a la vez las toman en el mismo orden). Así lo que ella haga a la vez (reservar otra ese día, quitar
  // la pausa) espera a que esto se guarde y ya ve la clase regresada y el día libre, o va antes y esto la espera.
  // Se bloquea como `lockStudent`, pero sin pedir la cuenta activa: una dada de baja no hace fallar la cancelación de
  // toda la clase, y su fila queda al día si la vuelven a activar.
  const alumnas = [...new Set([...rows, ...tarde].map((b) => b.studentId))].sort();
  for (const studentId of alumnas) await lockStudentRow(tx, studentId);
  // Las que el equipo ya le devolvió (devolver, panel de Alumnas) ya le regresaron la clase: no se suma otra vez (revisión
  // en xhigh del plan de Alumnas, 1). Solo pueden estar en falta o cancelada tarde (corregir la lista no pasa a tomada una
  // devuelta).
  const perdidas = [...rows, ...tarde].filter((b) => b.status === 'falta' || b.status === 'cancelada_tarde').map((b) => b.id);
  const devueltas = new Set(
    perdidas.length === 0
      ? []
      : (
          await tx
            .select({ bookingId: packageAdjustment.bookingId })
            .from(packageAdjustment)
            .where(and(inArray(packageAdjustment.bookingId, perdidas), eq(packageAdjustment.kind, 'devolver'), isNull(packageAdjustment.undoneAt)))
        ).map((d) => d.bookingId),
  );
  const paquetesTarde = new Map<string, Awaited<ReturnType<typeof packageOf>>>();
  for (const b of tarde) paquetesTarde.set(b.id, await packageOf(tx, b.packageId));
  const tardeGastaDia = tarde.length > 0 && (await getBookingRules(tx)).ilimitadoTardeGastaDia;
  // A quién se avisa: la misma regla con la que el panel lo anuncia antes de cancelar. Un solo aviso por alumna: si tenía
  // una en pie, el de siempre; si no, uno de «cancelaste tarde» aunque la haya cancelado tarde más de una vez (revisiones
  // del 2026-12-05). Con Ilimitado y el ajuste apagado, cancelar tarde no le gastó el día: no hay nada que decirle.
  const { avisos } = alCancelarLaClase(
    [...rows, ...tarde].map((b) => ({ id: b.id, studentId: b.studentId, status: b.status, ilimitado: paquetesTarde.get(b.id)?.classes === null, devuelta: devueltas.has(b.id) })),
    tardeGastaDia,
  );
  const conAviso = new Set(avisos.map((b) => b.id));
  for (const b of rows) {
    // El mismo `now` que la clase (arriba): `teniaAlCancelar` (`src/lib/equipo/dia.ts`) las cuenta por esa igualdad.
    await tx.update(booking).set({ status: 'cancelada', cancelledAt: now, updatedAt: now, ...SIN_MARCA }).where(eq(booking.id, b.id));
    const pkg = await packageOf(tx, b.packageId);
    if (!devueltas.has(b.id)) {
      await addMovement(tx, actor, { pkg, studentId: b.studentId, delta: 1, reason: 'clase_cancelada', bookingId: b.id });
    }
    if (conAviso.has(b.id)) {
      const datos = { v: VERSION_DATOS, tipo: 'clase_cancelada', clase, tarde: false, ilimitado: pkg.classes === null, mensaje: mensajeEnUnRenglon } as const;
      await notifyStudent(tx, b.studentId, notices.claseCancelada(b.id, label, mensaje), { datos });
    }
  }
  for (const b of tarde) {
    await tx.update(booking).set({ status: 'cancelada', updatedAt: now, ...SIN_MARCA }).where(eq(booking.id, b.id));
    const pkg = paquetesTarde.get(b.id)!;
    // Lo de cada cancelada tarde se regresa, con o sin aviso.
    if (!devueltas.has(b.id)) await addMovement(tx, actor, { pkg, studentId: b.studentId, delta: 1, reason: 'clase_cancelada', bookingId: b.id });
    if (conAviso.has(b.id)) {
      const datos = { v: VERSION_DATOS, tipo: 'clase_cancelada', clase, tarde: true, ilimitado: pkg.classes === null, mensaje: mensajeEnUnRenglon } as const;
      await notifyStudent(tx, b.studentId, notices.claseCanceladaTarde(b.id, cls.localDate, studioTime(cls.startsAt), pkg.classes === null, mensaje), { datos });
    }
  }
  // A quien el reloj ya le había contado esta clase como tomada, se le quitan de la bandeja las metas que ya no tiene
  // (ya bloqueada arriba, en el orden de siempre).
  for (const studentId of [...new Set(rows.filter((b) => b.status === 'tomada').map((b) => b.studentId))].sort()) await quitarMetasQueYaNoTiene(tx, studentId);
  // Regla 1: a cada alumna que le regresó una clase se le acomoda la fila (ya bloqueada arriba).
  const today = studioDate(now);
  for (const studentId of alumnas) await acomodarFila(tx, studentId, today);
  // La fila se cierra en silencio, también las ofertas en pie o ya pasadas de su hora: no hay «Se acabó el tiempo».
  await tx
    .update(waitlistEntry)
    .set({ status: 'vencida', updatedAt: now })
    .where(and(eq(waitlistEntry.classId, cls.id), inArray(waitlistEntry.status, ['esperando', 'ofrecida'])));
  // Los lugares apartados mientras pagaban: se sueltan, sin ofrecer (la clase ya no está); la compra sigue y su pantalla
  // dice por qué (spec 3b §5.7). `closeDay` y el horario de siempre pasan por aquí con cada clase.
  for (const h of await apartadosDeClase(tx, cls.id)) await cerrarLugarTx(tx, h.id, { status: 'soltado', reason: 'clase_cancelada', ofrecer: false }, now);
  // A la coach de la clase, en la campana (spec del panel, parte 2, sección 7); `closeDay` pasa por aquí con cada clase.
  await avisarCoach(tx, { tipo: 'cancelada', cls }, actorId(actor));
  return { returned: rows.length + tarde.length, avisadas: avisos.map((b) => b.studentId) };
}

/** Cerrar un día con una clase que ya empezó; también «Cancelar toda la clase» desde el Inicio (`soloSinEmpezar`, F9). */
export const CLASE_YA_EMPEZO = 'Alguna de esas clases ya empezó, ya no está o no es de esa parte del día. Carga otra vez el día.';
const HAY_OTRA = 'Ese día ya tiene otra clase por cancelar. Carga otra vez el día.';
const SIN_CLASES_POR_CANCELAR: Record<ParteDelDia, string> = {
  dia: 'Ese día ya no tiene clases por cancelar.',
  manana: 'La mañana de ese día ya no tiene clases por cancelar.',
  tarde: 'La tarde de ese día ya no tiene clases por cancelar.',
};

/**
 * Bloquea todas las clases de ese día, en orden de id (como `lockClasses`), en una sola consulta: una clase extra que se
 * deshace (se borra) a la vez se salta. Quien llama ya tiene el candado del día, así que ninguna se crea ni vuelve a ponerse
 * en pie mientras. Bloquea todas, también las canceladas, las ya empezadas y las de la otra parte: es más de lo justo (por
 * unos milisegundos frena, por ejemplo, pasar lista en la mañana mientras se cierra la tarde), pero más seguro y sin
 * cruces, porque todo va clase → alumnas (revisión de calidad de la tarea 16 del plan del panel, menor 2: se queda así).
 */
async function lockElDia(tx: Tx, date: string): Promise<ClassRow[]> {
  return tx.select().from(classSession).where(eq(classSession.localDate, date)).orderBy(asc(classSession.id)).for('no key update');
}

/**
 * Cerrar un día (D-30, «Cerrar este día»): cancela con la regla 10, en una sola transacción, las clases de ese día que
 * aún no empiezan (o las elegidas, que también deben no haber empezado). Las que ya empezaron se quedan («Se cancelan
 * las clases de hoy que aún no empiezan»). Solo días con clases ya creadas.
 * Con `parte` (la hoja: «Todo el día», «La mañana», «La tarde»; plan de la 2b, decisión 9), solo las de esa parte (corte
 * de las 14:00), y cada una guarda la parte en `cancel_origen`: «Volver a abrir» la usa. Las elegidas también tienen que
 * ser de esa parte. Sin `parte`, todo el día.
 * Con `todas`, las elegidas tienen que ser todas las que esa parte puede cancelar (las que la hoja enseñó): si alguien
 * agregó otra mientras, no se cierra nada; si no, el día quedaría «cerrado» con una clase que se puede reservar.
 * Si una clase falla, no se cancela ninguna (todo va en la misma transacción). `alGuardar` corre al final, en esa misma
 * transacción y con las clases bloqueadas: ahí el panel escribe la bitácora.
 * Candados: el del día (como mover, abrir una clase, volver a abrir y el horario de siempre) y, con él, se leen y se
 * bloquean las clases del día; luego las alumnas. Así una clase que otra operación crea ese día a la vez (el horario de
 * siempre) o ya está y se cierra, o se crea después y ve el día cerrado (encontrado con Postgres real, casos 24 de la
 * tarea 16 del plan del panel; M7 de la revisión de la tarea 12).
 * `avisadas`: a cuántas alumnas distintas se avisó (la que tenía dos clases ese día recibe dos avisos y cuenta una vez).
 */
export async function closeDay(
  db: Db,
  actor: StudioActor,
  input: { date: string; classIds?: string[]; todas?: boolean; reason?: string; parte?: ParteDelDia },
  now: Date,
  alGuardar?: (tx: Tx, r: { classes: string[]; returned: number; avisadas: number }) => Promise<void>,
): Promise<{ classes: string[]; returned: number; avisadas: number }> {
  assertStudio(actor, 'No encontramos ese día.');
  if (!isRealDate(input.date)) throw new UserFacingError('Revisa la fecha.');
  if (input.date < studioDate(now)) throw new UserFacingError('Ese día ya pasó.');
  if (input.classIds && input.classIds.length === 0) throw new UserFacingError('Elige al menos una clase.');
  const parte = input.parte ?? 'dia';
  if (!PARTES.includes(parte)) throw new UserFacingError(PARTE_NO_VALE);
  const delDia = await db
    .select({ id: classSession.id, status: classSession.status, startsAt: classSession.startsAt })
    .from(classSession)
    .where(eq(classSession.localDate, input.date));
  if (delDia.length === 0) throw new UserFacingError('Ese día no tiene clases.');
  // Las que aún se pueden cancelar: en pie, sin empezar y de esa parte (la misma regla se revisa abajo, ya con candado).
  const sePuede = (c: { status: string; startsAt: Date }) => c.status === 'programada' && c.startsAt.getTime() > now.getTime() && enLaParte(parte, c.startsAt);
  const porCancelar = new Set(delDia.filter(sePuede).map((c) => c.id));
  const ids = input.classIds ? [...new Set(input.classIds)] : [...porCancelar];
  if (input.classIds && ids.some((id) => !porCancelar.has(id))) throw new UserFacingError(CLASE_YA_EMPEZO);
  if (ids.length === 0) throw new UserFacingError(SIN_CLASES_POR_CANCELAR[parte]);
  return inBookingTx(db, async (tx) => {
    await candadoDelDia(tx, input.date);
    // Las clases primero y en orden (como toda operación de reservas); luego se revisa otra vez, ya bloqueadas, por si
    // otra operación la canceló o la movió (también de la mañana a la tarde) entre la lectura de arriba y aquí.
    // Todo el día (sin elegir): se vuelven a leer aquí, con el candado del día, y se cierran las que ahora se pueden: una
    // que se deshizo a la vez ya no sale, y una que otra operación creó antes del candado (el horario de siempre) sí. Si
    // una de las leídas arriba ya no se puede (otra la canceló o la movió a otra parte), lo frena como antes: la pantalla
    // tiene que cargar otra vez. Una elegida que ya no está también lo frena (`lockClasses`).
    let classes: Map<string, ClassRow>;
    if (input.classIds) {
      classes = await lockClasses(tx, ids);
      if (input.todas) {
        // Con el candado del día: agregar o mover una clase también lo toma, así que ninguna llega entre esto y el cierre.
        const delDiaAhora = await tx.select({ id: classSession.id, status: classSession.status, startsAt: classSession.startsAt }).from(classSession).where(eq(classSession.localDate, input.date));
        if (delDiaAhora.some((c) => sePuede(c) && !classes.has(c.id))) throw new UserFacingError(HAY_OTRA);
      }
    } else {
      const delDiaAhora = new Map((await lockElDia(tx, input.date)).map((c) => [c.id, c] as const));
      if (ids.some((id) => delDiaAhora.has(id) && !sePuede(delDiaAhora.get(id)!))) throw new UserFacingError(CLASE_YA_EMPEZO);
      classes = new Map([...delDiaAhora].filter(([, c]) => sePuede(c)));
    }
    if (classes.size === 0) throw new UserFacingError(SIN_CLASES_POR_CANCELAR[parte]);
    const bloqueadas = [...classes.keys()];
    for (const c of classes.values()) {
      if (c.localDate !== input.date || !sePuede(c)) throw new UserFacingError(CLASE_YA_EMPEZO);
    }
    // Todas sus alumnas, bloqueadas antes y en orden: cancelClassInTx vuelve a bloquear a las de cada clase, y así
    // nunca toma a una después de otra con id mayor (lo que podría trabarse con otra cancelación a la vez).
    const alumnas = await tx
      .selectDistinct({ id: booking.studentId })
      .from(booking)
      .where(and(inArray(booking.classId, bloqueadas), inArray(booking.status, ['reservada', 'cancelada_tarde'])));
    for (const id of alumnas.map((a) => a.id).sort()) await lockStudentRow(tx, id);
    let returned = 0;
    const avisadas = new Set<string>();
    for (const c of classes.values()) {
      const r = await cancelClassInTx(tx, actor, c, input.reason, now, parte);
      returned += r.returned;
      for (const id of r.avisadas) avisadas.add(id);
    }
    // Se bloquean y cancelan por id (el orden de los candados); a la pantalla se le dan por hora, como se leen en el día.
    const porHora = [...classes.values()].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime()).map((c) => c.id);
    const r = { classes: porHora, returned, avisadas: avisadas.size };
    await alGuardar?.(tx, r);
    return r;
  });
}
