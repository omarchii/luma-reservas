import { and, asc, eq, inArray, isNull, lte } from 'drizzle-orm';
import type { Db, DbOrTx } from '@/db';
import { classSession, teamMember, user } from '@/db/schema';
import { inBookingTx } from '@/lib/booking/core';
import { laHora, studioTime } from '@/lib/booking/time';
import { notifyUsers } from '@/lib/notifications/service';
import { hrefDeClase, hrefDelDia } from './inicio/enlaces';
import { diaConNumero } from './inicio/fechas';

/*
 * Avisarle a la coach cuando le cancelan, mueven o quitan una clase, o le dan una (spec del panel, parte 2, sección 7).
 * Va en la campana (`notification`, con la clase en `refId`); «Te esperan» enseña los de hoy y mañana sin leer. Se llama
 * dentro de la transacción del cambio: si el cambio no se guarda, el aviso tampoco.
 */

/**
 * `extra` y `avisoCoachAt` vienen con la fila de la clase: una extra con `avisoCoachAt` nulo aún no se le anuncia a su
 * coach. Son obligatorios: quien avisa sin ellos perdería ese silencio.
 */
type Clase = { id: string; localDate: string; startsAt: Date; coachId: string; extra: boolean; avisoCoachAt: Date | null };
export type CambioDeClase =
  | { tipo: 'cancelada'; cls: Clase }
  /** `cls` ya con su hora nueva; `antes`, la de antes. */
  | { tipo: 'movida'; cls: Clase; antes: Date }
  /**
   * `cls` ya con la coach nueva; `coachAntes`, la de antes; `nombreNueva`, el nombre de la nueva. `antes`: si la clase se
   * movió en el mismo cambio (el horario de siempre), la hora que conocía la coach de antes.
   */
  | { tipo: 'coach'; cls: Clase; coachAntes: string; nombreNueva: string; antes?: Date }
  | { tipo: 'abierta'; cls: Clase }
  | { tipo: 'reabierta'; cls: Clase }
  /** Se deshizo una clase extra que la coach ya conocía (plan de la 2b, decisión 16): la clase ya no existe. */
  | { tipo: 'quitada'; cls: Clase };
type Aviso = { para: 'actual' | 'antes'; message: string; href: string };

const de = (d: Date) => `de ${laHora(studioTime(d))}`;

/** Las frases y a dónde llevan. Pura. «Ya no das la clase» y «Se quitó la clase extra» llevan al día: esa clase ya no es suya, o ya no existe. */
export function avisosDe(c: CambioDeClase): Aviso[] {
  const dia = diaConNumero(c.cls.localDate);
  const h = laHora(studioTime(c.cls.startsAt));
  const aLaClase = hrefDeClase(c.cls);
  switch (c.tipo) {
    case 'cancelada':
      return [{ para: 'actual', message: `Se canceló tu clase ${de(c.cls.startsAt)} del ${dia}.`, href: aLaClase }];
    case 'movida':
      return [{ para: 'actual', message: `Tu clase ${de(c.antes)} del ${dia} pasó a ${h}.`, href: aLaClase }];
    case 'coach':
      return [
        { para: 'antes', message: `Ya no das la clase ${de(c.antes ?? c.cls.startsAt)} del ${dia}: la da ${c.nombreNueva}.`, href: hrefDelDia(c.cls.localDate) },
        { para: 'actual', message: `Te toca la clase ${de(c.cls.startsAt)} del ${dia}.`, href: aLaClase },
      ];
    case 'abierta':
      return [{ para: 'actual', message: `Te toca una clase nueva: el ${dia} a ${h}.`, href: aLaClase }];
    case 'reabierta':
      return [{ para: 'actual', message: `Se volvió a abrir tu clase ${de(c.cls.startsAt)} del ${dia}.`, href: aLaClase }];
    case 'quitada':
      return [{ para: 'actual', message: `Se quitó la clase extra del ${dia} a ${h}.`, href: hrefDelDia(c.cls.localDate) }];
  }
}

/**
 * La cuenta activa del panel ligada a esa ficha del equipo, si sigue en el equipo. Una cuenta desactivada no recibe avisos.
 * Una sin puesto sí, a propósito: no puede nada en el panel, pero su clase la sigue dando.
 */
export async function cuentaDeCoach(db: DbOrTx, coachId: string): Promise<string | null> {
  const [m] = await db
    .select({ userId: teamMember.userId })
    .from(teamMember)
    .innerJoin(user, eq(user.id, teamMember.userId))
    .where(and(eq(teamMember.id, coachId), isNull(teamMember.removedAt), eq(user.active, true)));
  return m?.userId ?? null;
}

/**
 * De esas fichas, las que no tienen a quién avisarle (`cuentaDeCoach` daría `null`): sin cuenta, con la cuenta desactivada o
 * quitadas del equipo. Para que las hojas de Clases digan «… no tiene cuenta: avísale tú.» (bloque 8, punto 13).
 */
export async function coachesSinCuenta(db: DbOrTx, coachIds: readonly string[]): Promise<Set<string>> {
  if (coachIds.length === 0) return new Set();
  const con = await db
    .select({ id: teamMember.id })
    .from(teamMember)
    .innerJoin(user, eq(user.id, teamMember.userId))
    .where(and(inArray(teamMember.id, [...coachIds]), isNull(teamMember.removedAt), eq(user.active, true)));
  const conCuenta = new Set(con.map((c) => c.id));
  return new Set(coachIds.filter((id) => !conCuenta.has(id)));
}

/** Una clase extra cuyo «Te toca una clase nueva» aún no sale (plan de la 2b, decisión 16): su coach todavía no sabe de ella. */
const avisoPendiente = (cls: Clase) => cls.extra && cls.avisoCoachAt === null;

/**
 * Le avisa a la coach de la clase (y, al cambiarla, a la de antes). Sin cuenta, no se avisa a nadie; a quien hizo el
 * cambio, tampoco (lectura 8 de la spec). `quien` es el id de la cuenta que hizo el cambio, o null si fue el sistema.
 * Mientras el aviso de una clase extra no sale, cancelarla, moverla, cambiarle la coach o volver a abrirla no le avisa a
 * nadie: a los 5 minutos el reloj (`avisarExtras`) le anuncia cómo quedó a la coach que tenga entonces, si sigue en pie.
 */
export async function avisarCoach(tx: DbOrTx, c: CambioDeClase, quien: string | null): Promise<void> {
  if (c.tipo !== 'abierta' && c.tipo !== 'quitada' && avisoPendiente(c.cls)) return;
  for (const a of avisosDe(c)) {
    const coachId = a.para === 'antes' && c.tipo === 'coach' ? c.coachAntes : c.cls.coachId;
    const userId = await cuentaDeCoach(tx, coachId);
    if (!userId || userId === quien) continue;
    await notifyUsers(tx, [userId], { message: a.message, href: a.href, refId: c.cls.id, actorId: quien });
  }
}

/** Cuántos minutos espera el aviso de una clase extra (plan de la 2b, decisión 16): si se deshace antes, a su coach no le llega nada. */
export const ESPERA_AVISO_EXTRA_MIN = 5;

/**
 * Paso del reloj, cada minuto (plan de la 2b, decisión 16): a la coach de cada clase extra abierta hace
 * `ESPERA_AVISO_EXTRA_MIN` minutos o más (`created_at`), en pie y aún sin aviso (`aviso_coach_at` nulo), le llega «Te toca
 * una clase nueva…» como quedó (su hora y su coach de ahora), y la clase queda marcada con `aviso_coach_at`. Si ya empezó,
 * solo se marca. Si su coach no tiene cuenta, también se marca: no se vuelve a intentar. Las clases se bloquean por id
 * (`for no key update` con `order by id`, como `lockClasses`) y no se toma ningún candado de aviso: lo que a la vez la
 * deshace, la cancela o la mueve espera y la encuentra ya marcada (y avisa como a cualquier clase), o va antes y aquí ya no
 * sale (Postgres vuelve a revisar el `where` con la fila nueva) o sale ya como quedó. Devuelve cuántas marcó.
 */
export async function avisarExtras(db: Db, now: Date): Promise<number> {
  const abiertaAntesDe = new Date(now.getTime() - ESPERA_AVISO_EXTRA_MIN * 60_000);
  return inBookingTx(db, async (tx) => {
    const extras = await tx
      .select()
      .from(classSession)
      .where(and(eq(classSession.extra, true), eq(classSession.status, 'programada'), isNull(classSession.avisoCoachAt), lte(classSession.createdAt, abiertaAntesDe)))
      .orderBy(asc(classSession.id))
      .for('no key update');
    for (const cls of extras) {
      if (now.getTime() < cls.startsAt.getTime()) await avisarCoach(tx, { tipo: 'abierta', cls }, null);
      await tx.update(classSession).set({ avisoCoachAt: now }).where(eq(classSession.id, cls.id));
    }
    return extras.length;
  });
}
