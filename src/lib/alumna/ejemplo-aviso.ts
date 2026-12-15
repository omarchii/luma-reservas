import 'server-only';
import { and, asc, eq, gt } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { classSession } from '@/db/schema';
import { coachViews } from '@/lib/alumna/horario';
import { laOLas, studioTime, timeLabel } from '@/lib/booking/time';

/**
 * El aviso de ejemplo de «¿Te recordamos tus clases?» al abrir desde el inicio, cuando todavía no reserva: con la hora y la
 * coach de la siguiente clase del estudio y el reformer del dibujo («Reformer 3»). Lleva «ejemplo» a la derecha: nadie
 * cree que ya tiene clase. Sin clases programadas, el del dibujo sin coach («Choques y preguntas», 5, aprobado con el plan).
 */
export async function ejemploDeAviso(db: DbOrTx, now: Date): Promise<string> {
  const [c] = await db
    .select({ startsAt: classSession.startsAt, coachId: classSession.coachId })
    .from(classSession)
    .where(and(eq(classSession.status, 'programada'), gt(classSession.startsAt, now)))
    .orderBy(asc(classSession.startsAt))
    .limit(1);
  if (!c) return 'Tu clase es hoy a las 6:00 PM. Reformer 3.';
  const [coach] = await coachViews(db, [c.coachId]);
  const time = studioTime(c.startsAt);
  return `Tu clase es hoy a ${laOLas(time)} ${timeLabel(time)}${coach ? ` con ${coach.short}` : ''}. Reformer 3.`;
}
