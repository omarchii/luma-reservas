import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { teamMember } from '@/db/schema';
import { logAudit } from '@/lib/audit';
import { abrirClase, deshacerClaseExtra } from '@/lib/booking/clase-extra';
import { coachShortName } from '@/lib/booking/coach-name';
import { dayMonth, laHora, studioTime } from '@/lib/booking/time';
import { puede, type Equipo } from './acceso';

/*
 * «Abrir una clase o un día antes» desde el panel (sección 12 de la spec; plan de la 2b, decisiones 5 y 7): todo pide
 * `clases.abrir` y deja su renglón en la bitácora, en la misma transacción. Resúmenes en tercera persona, sin alumnas.
 */

const cuando = (c: { localDate: string; startsAt: Date }) => `${dayMonth(c.localDate)} a ${laHora(studioTime(c.startsAt))}`;

/** Abre una clase extra en un hueco (decisión 7). */
export async function abrirClaseEquipo(db: Db, e: Equipo, input: { date: string; time: string; coachId: string; durationMinutes?: number }, now: Date) {
  const actor = puede(e, 'clases.abrir');
  return abrirClase(db, actor, input, now, async (tx, cls) => {
    const [coach] = await tx.select({ name: teamMember.name }).from(teamMember).where(eq(teamMember.id, cls.coachId));
    await logAudit(tx, {
      actorId: e.id,
      action: 'clase.abrir',
      entity: 'clase',
      entityId: cls.id,
      summary: `Abrió una clase extra el ${cuando(cls)} con ${coachShortName(coach.name)}`,
    });
  });
}

/** «Deshacer» una clase extra que nadie ha reservado ni espera. */
export async function deshacerClaseExtraEquipo(db: Db, e: Equipo, input: { classId: string }, now: Date) {
  const actor = puede(e, 'clases.abrir');
  return deshacerClaseExtra(db, actor, input, now, (tx, cls) =>
    logAudit(tx, { actorId: e.id, action: 'clase.abrir_deshacer', entity: 'clase', entityId: cls.id, summary: `Deshizo la clase extra del ${cuando(cls)}` }),
  );
}
