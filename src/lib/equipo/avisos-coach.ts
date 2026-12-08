import { and, eq, isNull } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { teamMember, user } from '@/db/schema';
import { laHora, studioTime } from '@/lib/booking/time';
import { notifyUsers } from '@/lib/notifications/service';
import { hrefDeClase, hrefDelDia } from './inicio/enlaces';
import { diaConNumero } from './inicio/fechas';

/*
 * Avisarle a la coach cuando le cancelan, mueven o quitan una clase, o le dan una (spec del panel, parte 2, sección 7).
 * Va en la campana (`notification`, con la clase en `refId`); «Te esperan» enseña los de hoy y mañana sin leer. Se llama
 * dentro de la transacción del cambio: si el cambio no se guarda, el aviso tampoco.
 */

type Clase = { id: string; localDate: string; startsAt: Date; coachId: string };
export type CambioDeClase =
  | { tipo: 'cancelada'; cls: Clase }
  /** `cls` ya con su hora nueva; `antes`, la de antes. */
  | { tipo: 'movida'; cls: Clase; antes: Date }
  /** `cls` ya con la coach nueva; `coachAntes`, la de antes; `nombreNueva`, el nombre de la nueva. */
  | { tipo: 'coach'; cls: Clase; coachAntes: string; nombreNueva: string }
  | { tipo: 'abierta'; cls: Clase }
  | { tipo: 'reabierta'; cls: Clase };
type Aviso = { para: 'actual' | 'antes'; message: string; href: string };

const de = (d: Date) => `de ${laHora(studioTime(d))}`;

/** Las frases y a dónde llevan. Pura. «Ya no das la clase» lleva al día: esa clase ya no es suya y no la puede abrir. */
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
        { para: 'antes', message: `Ya no das la clase ${de(c.cls.startsAt)} del ${dia}: la da ${c.nombreNueva}.`, href: hrefDelDia(c.cls.localDate) },
        { para: 'actual', message: `Te toca la clase ${de(c.cls.startsAt)} del ${dia}.`, href: aLaClase },
      ];
    case 'abierta':
      return [{ para: 'actual', message: `Te toca una clase nueva: el ${dia} a ${h}.`, href: aLaClase }];
    case 'reabierta':
      return [{ para: 'actual', message: `Se volvió a abrir tu clase ${de(c.cls.startsAt)} del ${dia}.`, href: aLaClase }];
  }
}

/** La cuenta activa del panel ligada a esa ficha del equipo, si sigue en el equipo. Una cuenta desactivada no recibe avisos. */
async function cuentaDe(db: DbOrTx, coachId: string): Promise<string | null> {
  const [m] = await db
    .select({ userId: teamMember.userId })
    .from(teamMember)
    .innerJoin(user, eq(user.id, teamMember.userId))
    .where(and(eq(teamMember.id, coachId), isNull(teamMember.removedAt), eq(user.active, true)));
  return m?.userId ?? null;
}

/**
 * Le avisa a la coach de la clase (y, al cambiarla, a la de antes). Sin cuenta, no se avisa a nadie; a quien hizo el
 * cambio, tampoco (lectura 8 de la spec). `quien` es el id de la cuenta que hizo el cambio, o null si fue el sistema.
 */
export async function avisarCoach(tx: DbOrTx, c: CambioDeClase, quien: string | null): Promise<void> {
  for (const a of avisosDe(c)) {
    const coachId = a.para === 'antes' && c.tipo === 'coach' ? c.coachAntes : c.cls.coachId;
    const userId = await cuentaDe(tx, coachId);
    if (!userId || userId === quien) continue;
    await notifyUsers(tx, [userId], { message: a.message, href: a.href, refId: c.cls.id, actorId: quien });
  }
}
