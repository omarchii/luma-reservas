import { and, eq, isNull } from 'drizzle-orm';
import type { Db, DbOrTx, Tx } from '@/db';
import { booking, classSession, paymentHold, sale, setting, teamMember, waitlistEntry } from '@/db/schema';
import { loadEstudio } from '@/lib/alumna/estudio';
import { avisarCoach, cuentaDeCoach } from '@/lib/equipo/avisos-coach';
import { UserFacingError, isUniqueViolation } from '@/lib/errors';
import { closeNotifications } from '@/lib/notifications/service';
import { readWeek, type Semana } from '@/lib/settings/hours';
import { readState } from '@/lib/system-state';
import { isUuid } from '@/lib/validation';
import { HORA, UNA_POR_HORA, YA_HAY_OTRA, candadoDelDia, seEncima, yaNoSeReserva } from './class-move';
import { coachShortName } from './coach-name';
import { actorId, assertStudio, inBookingTx, lockClass, pgConstraint, type ClassRow, type StudioActor } from './core';
import { reservaCerrada } from './decide';
import { FUERA_DE_HORA, esHoraParaAbrir } from './huecos';
import { getBookingRules } from './rules';
import { dayMonth, isRealDate, laHora, studioInstant } from './time';

/*
 * Abrir una clase fuera del horario de siempre, a cualquier hora en punto de 6:00 AM a 9:00 PM (plan de la 2b, decisión 7
 * con el bloque 6; spec del panel, sección 6.2). Queda `extra`: el horario de siempre no la toca (decisión 4) y su
 * «Deshacer» la puede borrar mientras nadie la haya reservado ni esté en su lista de espera. A las alumnas no se les
 * avisa (decisión 15). A la coach, a los 5 minutos y por el reloj (decisión 16, `avisarExtras`): abrirla deja su aviso
 * pendiente (`aviso_coach_at` nulo), salvo que la abra su misma coach; deshacerla ya avisada le dice «Se quitó la clase
 * extra…». Candados: el del día (`candadoDelDia`, como mover y volver a abrir) y, para deshacer, la clase.
 */

const MIN = 60_000;
export const DURACION_MIN = 30;
export const DURACION_MAX = 120;
/** Vive en `class-move.ts` desde que mover tampoco deja ir a una hora cerrada (bloque 8); se vuelve a exportar aquí. */
export { yaNoSeReserva };
const ES_DEL_HORARIO = 'Esa clase es del horario de siempre: no se puede deshacer. Si hace falta, cancélala.';
const YA_RESERVADA = 'Alguien ya la reservó: ya no se puede deshacer. Si hace falta, cancélala.';
const YA_EN_ESPERA = 'Alguien ya se anotó en su lista de espera: ya no se puede deshacer. Si hace falta, cancélala.';

/**
 * El horario de atención del estudio (Estudio › Horario, ajuste `horario`), por día de la semana (0 lunes … 6 domingo).
 * Un día que no se entiende o que no está, cerrado. Se lee directo de `setting`, como `getBookingRules`. Ya no limita abrir
 * una clase (D-50): solo decide si el domingo sale en la semana a quien abre clases (`semana.ts`).
 */
export async function horarioDeAtencion(db: DbOrTx): Promise<Semana> {
  const [row] = await db.select({ value: setting.value }).from(setting).where(eq(setting.key, 'horario'));
  const renglones = (row?.value as { renglones?: unknown } | undefined)?.renglones;
  return readWeek(renglones).week;
}

/**
 * El último día con clases armadas: lo que el reloj ya creó (`reservas.clases_hasta`, tarea 4), no la cuenta de hoy +
 * `horizonteDias`, que se le adelanta al empezar el día o al subir `abreDias` y se queda corta al bajarlo (revisión del plan,
 * P1-I2). `null`: el reloj nunca ha creado nada. Se lee dentro de la transacción de quien abre: el reloj escribe las clases
 * y esta fecha en la misma transacción, así que hasta aquí las clases de siempre ya están y `seEncima` las ve.
 */
export async function armadoHasta(db: DbOrTx): Promise<string | null> {
  return readState<string>(db, 'reservas.clases_hasta');
}

/** «Ese día aún no tiene clases: se arman hasta el 9 dic.»; sin nada armado, sin la fecha. */
export const aunSinClases = (hasta: string | null, que: 'Ese día' | 'Esa semana' = 'Ese día') =>
  hasta === null ? `${que} aún no tiene clases.` : `${que} aún no tiene clases: se arman hasta el ${dayMonth(hasta)}.`;

/**
 * «Alguien acaba de agregar una clase a las 8:00 PM. Elige otra hora.» A esa hora ya hay una clase en pie que se encimaría:
 * otra persona la abrió mientras se veía el cuadro (o llegaron juntas y el índice de una por hora frenó a una). Va con el
 * campo `time`, para que la pantalla tache esa hora (spec del panel, sección 6.2).
 */
export const alguienAbrio = (time: string) => `Alguien acaba de agregar una clase a ${laHora(time)}. Elige otra hora.`;

/**
 * Abre una clase `extra` en ese día y hora, con esa coach. La hora: en punto, de 6:00 AM a 9:00 PM (D-50; el horario de
 * atención no cuenta), que aún se pueda reservar (`cierraMinutos`) y que no se encime con otra clase en pie; la coach,
 * instructora. La duración, la más común del horario (`loadEstudio`) o la que se mande (30 a 120). Solo hasta el último día
 * armado (`armadoHasta`). Si las alumnas ya ven ese día, se reserva desde ese momento. A la
 * coach no se le avisa aquí: el reloj le avisa a los 5 minutos (`avisarExtras`); si quien abre es la cuenta de esa misma
 * coach, `aviso_coach_at` ya sale puesto. `alGuardar` corre al final, en la misma transacción y con la clase ya creada:
 * ahí el panel escribe la bitácora. Si falla, no se abre.
 */
export async function abrirClase(
  db: Db,
  actor: StudioActor,
  input: { date: string; time: string; coachId: string; durationMinutes?: number },
  now: Date,
  alGuardar?: (tx: Tx, cls: ClassRow) => Promise<void>,
): Promise<{ classId: string }> {
  assertStudio(actor, 'No encontramos ese día.');
  if (!isRealDate(input.date)) throw new UserFacingError('Revisa la fecha.');
  if (!HORA.test(input.time)) throw new UserFacingError('Revisa la hora.');
  if (!esHoraParaAbrir(input.time)) throw new UserFacingError(FUERA_DE_HORA, 'time');
  const pedida = input.durationMinutes;
  if (pedida !== undefined && (!Number.isInteger(pedida) || pedida < DURACION_MIN || pedida > DURACION_MAX)) {
    throw new UserFacingError(`La clase dura de ${DURACION_MIN} a ${DURACION_MAX} minutos.`, 'durationMinutes');
  }
  const inicio = studioInstant(input.date, input.time);
  if (inicio.getTime() <= now.getTime()) throw new UserFacingError('Esa hora ya pasó.');
  try {
    return await inBookingTx(db, async (tx) => {
      await candadoDelDia(tx, input.date);
      const hasta = await armadoHasta(tx);
      if (hasta === null || input.date > hasta) throw new UserFacingError(aunSinClases(hasta));
      // Solo una hora que aún se puede reservar (como los huecos de la semana y el cuadro de abrir).
      const rules = await getBookingRules(tx);
      if (reservaCerrada(inicio, now, rules)) throw new UserFacingError(yaNoSeReserva(rules));
      // La del cuadro (`cuadroAbrirClase` tacha con ella); sin una pedida, la de la clase.
      const comun = (await loadEstudio(tx, now)).minutos;
      const duracion = pedida ?? comun;
      // Solo fichas de instructora que siguen en el equipo (como «Cambiar la coach de un día»).
      const [coach] = isUuid(input.coachId)
        ? await tx
            .select({ id: teamMember.id, name: teamMember.name, kind: teamMember.kind })
            .from(teamMember)
            .where(and(eq(teamMember.id, input.coachId), isNull(teamMember.removedAt)))
            // `for share`: si alguien la está quitando del equipo, se espera y ya no se encuentra (caso 8 de Fable de la 2b).
            .for('share')
        : [];
      if (!coach) throw new UserFacingError('No encontramos a esa coach.');
      if (coach.kind !== 'instructora') throw new UserFacingError(`${coachShortName(coach.name)} no da clases: elige a una coach.`);
      const fin = new Date(inicio.getTime() + duracion * MIN);
      // Hay un solo salón: con esto basta, también si la que choca es de la misma coach. Dos personas que agregan a la misma
      // hora con la coach del turno leen «Alguien acaba de agregar…» (spec del panel, 6.2).
      if (await seEncima(tx, inicio, fin)) {
        // Si con la duración del cuadro la hora estaba libre, lo que choca es la duración más larga que se pidió, no alguien
        // que acaba de agregar (revisión de la 6b).
        const conLaDelCuadro = duracion <= comun || (await seEncima(tx, inicio, new Date(inicio.getTime() + comun * MIN)));
        throw conLaDelCuadro ? new UserFacingError(alguienAbrio(input.time), 'time') : new UserFacingError(YA_HAY_OTRA, 'durationMinutes');
      }
      // El aviso a la coach queda pendiente (lo manda el reloj a los 5 minutos de `createdAt`, decisión 16), salvo que la
      // abra ella misma: entonces ya lo sabe y se marca como avisada.
      const quien = actorId(actor);
      const laAbreSuCoach = quien !== null && quien === (await cuentaDeCoach(tx, coach.id));
      const [cls] = await tx
        .insert(classSession)
        .values({ localDate: input.date, startsAt: inicio, durationMinutes: duracion, coachId: coach.id, extra: true, createdAt: now, avisoCoachAt: laAbreSuCoach ? now : null })
        .returning();
      await alGuardar?.(tx, cls);
      return { classId: cls.id };
    });
  } catch (err) {
    // Otra cosa creó una clase a esa misma hora a la vez (otra persona, el reloj, el horario): el índice de una por hora la frena.
    if (isUniqueViolation(err) && pgConstraint(err) === UNA_POR_HORA) throw new UserFacingError(alguienAbrio(input.time), 'time');
    throw err;
  }
}

/**
 * «Deshacer» una clase extra: la borra si aún no empieza y si nadie la ha reservado (ninguna reserva, en ningún estado:
 * una cancelada también deja historia en el paquete) ni se ha anotado en su lista de espera. Si no, se cancela como
 * cualquier otra. Con la clase bloqueada, una reserva a la vez espera y, al soltarse, ya no la encuentra; el reloj también
 * (`avisarExtras`): o ya le avisó a la coach (y aquí le llega «Se quitó la clase extra…») o al soltarse ya no la encuentra
 * (y no le llega nada). `alGuardar` corre al final, en la misma transacción, con la clase como estaba: ahí el panel escribe
 * la bitácora.
 */
export async function deshacerClaseExtra(
  db: Db,
  actor: StudioActor,
  input: { classId: string },
  now: Date,
  alGuardar?: (tx: Tx, cls: ClassRow) => Promise<void>,
): Promise<void> {
  assertStudio(actor, 'No encontramos esa clase.');
  await inBookingTx(db, async (tx) => {
    const cls = await lockClass(tx, input.classId);
    if (!cls.extra) throw new UserFacingError(ES_DEL_HORARIO);
    if (cls.status !== 'programada') throw new UserFacingError('Esta clase ya estaba cancelada.');
    if (now.getTime() >= cls.startsAt.getTime()) throw new UserFacingError('Esta clase ya empezó.');
    const [reserva] = await tx.select({ id: booking.id }).from(booking).where(eq(booking.classId, cls.id)).limit(1);
    if (reserva) throw new UserFacingError(YA_RESERVADA);
    // Una compra en línea que la nombra (un lugar apartado en cualquier estado, o la venta que la pidió): la clase ya tiene
    // historia y sus llaves (`restrict`) no dejan borrarla; si el lugar sigue apartado, alguien la está pagando. Frena con
    // el mismo texto, sin uno nuevo (respuesta del usuario, pregunta 6 del plan del 3b). Con la clase bloqueada, apartar
    // (que la bloquea primero) ya terminó o espera, y al soltarse ya no la encuentra.
    const [lugar] = await tx.select({ id: paymentHold.id }).from(paymentHold).where(eq(paymentHold.classId, cls.id)).limit(1);
    const [venta] = lugar ? [] : await tx.select({ id: sale.id }).from(sale).where(eq(sale.classId, cls.id)).limit(1);
    if (lugar || venta) throw new UserFacingError(YA_RESERVADA);
    const [espera] = await tx.select({ id: waitlistEntry.id }).from(waitlistEntry).where(eq(waitlistEntry.classId, cls.id)).limit(1);
    if (espera) throw new UserFacingError(YA_EN_ESPERA);
    // Si la coach ya recibió «Te toca una clase nueva», se le dice que se quitó (con liga al día: la clase ya no existe).
    // Antes se cierran los avisos viejos de esa clase (llevan a una clase que ya no estará). Si su aviso seguía
    // pendiente, no se entera de nada (decisión 16).
    if (cls.avisoCoachAt !== null) {
      await closeNotifications(tx, cls.id);
      await avisarCoach(tx, { tipo: 'quitada', cls }, actorId(actor));
    }
    await tx.delete(classSession).where(eq(classSession.id, cls.id));
    await alGuardar?.(tx, cls);
  });
}
