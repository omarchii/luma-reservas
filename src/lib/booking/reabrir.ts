import { asc, eq, inArray } from 'drizzle-orm';
import type { Db, Tx } from '@/db';
import { classSession, teamMember } from '@/db/schema';
import { avisarCoach } from '@/lib/equipo/avisos-coach';
import { UserFacingError, isUniqueViolation } from '@/lib/errors';
import { PARTES, PARTE_NO_VALE, enLaParte, type CancelOrigen, type ParteDelDia } from './class-cancel';
import { UNA_POR_HORA, YA_HAY_OTRA, candadoDelDia, seEncima } from './class-move';
import { actorId, assertStudio, inBookingTx, pgConstraint, type ClassRow, type StudioActor } from './core';
import { coachShortName } from './coach-name';
import { isRealDate, laHora, studioDate, studioTime } from './time';

/*
 * Volver a abrir un día, su mañana o su tarde (spec del panel, sección 11 y lectura 5; plan de la 2b, decisión 8). Solo lo
 * que se cerró con «Cerrar este día» (`cancel_origen` `dia`, `manana` o `tarde`) y aún no empieza: una clase cancelada
 * sola, o por un horario nuevo, no se reabre (se abre otra en su hueco). Quedan en pie y vacías: sus reservas siguen
 * canceladas (a cada alumna ya se le regresó la clase y se le avisó), su lista de espera sigue cerrada y a las alumnas no
 * se les avisa (decisión 15). A la coach de cada clase que vuelve, sí, al momento y en la campana (decisión 16; spec del
 * panel, parte 2, sección 7), salvo que sea ella quien la vuelve a abrir. Si a esa hora ya hay otra clase en pie (una
 * extra en su hueco), esa no se abre y se cuenta aparte.
 * Candados: el del día (como mover y abrir una clase), luego las clases del día por id, leídas ya con él, y las fichas de
 * sus coaches `for share` (si alguien la está quitando del equipo, se espera y se ve quitada). El aviso no toma candados.
 * Una clase de una coach que ya no está en el equipo no se vuelve a abrir (caso 8 de Fable de la 2b).
 */

const MIN = 60_000;
/** Qué cierres abre cada parte: el día, los tres; la mañana, lo de la mañana de un cierre del día o de la mañana; igual la tarde. */
const ABRE: Record<ParteDelDia, readonly CancelOrigen[]> = { dia: ['dia', 'manana', 'tarde'], manana: ['dia', 'manana'], tarde: ['dia', 'tarde'] };
const NADA_QUE_ABRIR: Record<ParteDelDia, string> = {
  dia: 'Ese día no tiene clases cerradas que volver a abrir.',
  manana: 'La mañana de ese día no tiene clases cerradas que volver a abrir.',
  tarde: 'La tarde de ese día no tiene clases cerradas que volver a abrir.',
};

/**
 * Vuelve a poner en pie lo cerrado de ese día y esa parte. `alGuardar` corre al final, en la misma transacción y con las
 * clases bloqueadas: ahí el panel escribe la bitácora. Si falla, no se abre nada.
 */
export async function reabrir(
  db: Db,
  actor: StudioActor,
  input: { date: string; parte: ParteDelDia },
  now: Date,
  alGuardar?: (tx: Tx, r: { reabiertas: number; ocupadas: number }) => Promise<void>,
): Promise<{ reabiertas: number; ocupadas: number }> {
  assertStudio(actor, 'No encontramos ese día.');
  if (!isRealDate(input.date)) throw new UserFacingError('Revisa la fecha.');
  if (!PARTES.includes(input.parte)) throw new UserFacingError(PARTE_NO_VALE);
  if (input.date < studioDate(now)) throw new UserFacingError('Ese día ya pasó.');
  const porAbrir = (c: Pick<ClassRow, 'status' | 'localDate' | 'startsAt' | 'cancelOrigen'>) =>
    c.status === 'cancelada' &&
    c.localDate === input.date &&
    c.startsAt.getTime() > now.getTime() &&
    ABRE[input.parte].includes(c.cancelOrigen as CancelOrigen) &&
    enLaParte(input.parte, c.startsAt);
  try {
    return await inBookingTx(db, async (tx) => {
      await candadoDelDia(tx, input.date);
      // Las del día se leen y se bloquean aquí, ya con el candado (en orden de id, como `lockClasses`, en una sola
      // consulta): una que otra operación cerró o creó cerrada ese día antes del candado (el horario de siempre en un
      // turno cerrado) también vuelve; antes se leían fuera y esa se quedaba cerrada (encontrado con Postgres real, caso
      // 25 de la tarea 16 del plan del panel). Se abren por hora. Se bloquean todas las del día, no solo las cerradas de esa
      // parte: más de lo justo, pero más seguro y sin cruces (revisión de calidad de la tarea 16, menor 2: se queda así).
      const delDia = await tx.select().from(classSession).where(eq(classSession.localDate, input.date)).orderBy(asc(classSession.id)).for('no key update');
      const clases = delDia.filter(porAbrir).sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
      if (clases.length === 0) throw new UserFacingError(NADA_QUE_ABRIR[input.parte]);
      const coaches = await tx
        .select({ id: teamMember.id, name: teamMember.name, removedAt: teamMember.removedAt })
        .from(teamMember)
        .where(inArray(teamMember.id, [...new Set(clases.map((c) => c.coachId))]))
        .orderBy(asc(teamMember.id))
        .for('share');
      const fuera = new Map(coaches.filter((x) => x.removedAt !== null).map((x) => [x.id, x.name]));
      const deQuienSeFue = clases.find((c) => fuera.has(c.coachId));
      if (deQuienSeFue) {
        throw new UserFacingError(
          `${coachShortName(fuera.get(deQuienSeFue.coachId)!)} ya no está en el equipo: su clase de ${laHora(studioTime(deQuienSeFue.startsAt))} no se puede volver a abrir. Abre otra en ese hueco.`,
        );
      }
      let reabiertas = 0;
      let ocupadas = 0;
      for (const c of clases) {
        // Un solo salón: si otra clase en pie se encima (también una que se acaba de volver a abrir), esta se queda cerrada.
        if (await seEncima(tx, c.startsAt, new Date(c.startsAt.getTime() + c.durationMinutes * MIN), { menos: c.id })) {
          ocupadas++;
          continue;
        }
        await tx
          .update(classSession)
          .set({ status: 'programada', cancelledAt: null, cancelReason: null, cancelledBy: null, cancelOrigen: null })
          .where(eq(classSession.id, c.id));
        // A su coach, «Se volvió a abrir tu clase…» (a quien la vuelve a abrir, no).
        await avisarCoach(tx, { tipo: 'reabierta', cls: c }, actorId(actor));
        reabiertas++;
      }
      const r = { reabiertas, ocupadas };
      await alGuardar?.(tx, r);
      return r;
    });
  } catch (err) {
    // Si algo que no toma el candado del día pone en pie a la vez otra clase a esa misma hora, el índice de una clase por
    // hora lo frena y se dice como en «Mover una clase».
    if (isUniqueViolation(err) && pgConstraint(err) === UNA_POR_HORA) throw new UserFacingError(YA_HAY_OTRA);
    throw err;
  }
}
