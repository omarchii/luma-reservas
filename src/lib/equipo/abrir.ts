import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { teamMember } from '@/db/schema';
import { logAudit } from '@/lib/audit';
import { abrirDia, abrirSemana, deshacerSemana } from '@/lib/booking/abrir-dias';
import { abrirClase, deshacerClaseExtra } from '@/lib/booking/clase-extra';
import { coachShortName } from '@/lib/booking/coach-name';
import { dayMonth, laHora, studioTime } from '@/lib/booking/time';
import { puede, type Equipo } from './acceso';

/*
 * «Abrir una clase o un día antes» desde el panel (sección 12 de la spec; plan de la 2b, decisiones 5 y 7): todo pide
 * `clases.abrir` (abrir una clase, además, `clases.ver_todas`) y deja su renglón en la bitácora, en la misma transacción.
 * Resúmenes en tercera persona, sin alumnas.
 */

const cuando = (c: { localDate: string; startsAt: Date }) => `${dayMonth(c.localDate)} a ${laHora(studioTime(c.startsAt))}`;

/**
 * Abre una clase extra en un hueco (decisión 7). Como «Cerrar este día», pide también «Ver todas las clases»: busca el
 * hueco entre las clases de todo el estudio (menor 7 de la revisión de la rama de la 2b).
 */
export async function abrirClaseEquipo(db: Db, e: Equipo, input: { date: string; time: string; coachId: string; durationMinutes?: number }, now: Date) {
  puede(e, 'clases.ver_todas');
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

const nDias = (n: number) => `${n} ${n === 1 ? 'día' : 'días'}`;

/**
 * Los días, en orden y con el mes solo al cerrar cada mes: «3, 5 y 6 dic»; «30 nov, 1 y 2 dic». Uno por uno, no un rango:
 * con uno ya abierto en medio, «del 3 al 6» diría que también abrió el 4 (revisión del plan, P1-M4).
 */
function listaDeDias(fechas: string[]): string {
  const partes = fechas.map((f, i) => {
    const [dia, mes] = dayMonth(f).split(' ');
    const siguiente = fechas[i + 1];
    return siguiente !== undefined && dayMonth(siguiente).split(' ')[1] === mes ? dia : `${dia} ${mes}`;
  });
  return partes.length === 1 ? partes[0] : `${partes.slice(0, -1).join(', ')} y ${partes[partes.length - 1]}`;
}

/** «Abrir ya» un día, con o sin los de en medio (D-35, regla 1). Sin «Deshacer». */
export async function abrirDiaEquipo(db: Db, e: Equipo, input: { fecha: string; conIntermedios: boolean }, now: Date) {
  const actor = puede(e, 'clases.abrir');
  return abrirDia(db, actor, input, now, (tx, r) =>
    logAudit(tx, {
      actorId: e.id,
      action: 'dia.abrir',
      entity: 'dia',
      entityId: input.fecha,
      summary: r.dias.length === 1 ? `Abrió antes el día ${dayMonth(r.dias[0])}` : `Abrió antes ${nDias(r.dias.length)}: ${listaDeDias(r.dias)}`,
    }),
  );
}

/** «Abrir ya toda la semana» (decisión 5): devuelve el `lote` para su «Deshacer». */
export async function abrirSemanaEquipo(db: Db, e: Equipo, input: { lunes: string }, now: Date) {
  const actor = puede(e, 'clases.abrir');
  return abrirSemana(db, actor, input, now, (tx, r) =>
    logAudit(tx, {
      actorId: e.id,
      action: 'semana.abrir',
      entity: 'dia',
      entityId: input.lunes,
      summary: `Abrió antes la semana del ${dayMonth(input.lunes)} (${nDias(r.dias.length)})`,
    }),
  );
}

/** «Deshacer» de la semana: cierra los días donde nadie reservó ni espera; la bitácora dice cuántos se quedan. */
export async function deshacerSemanaEquipo(db: Db, e: Equipo, input: { lote: string }, now: Date) {
  const actor = puede(e, 'clases.abrir');
  return deshacerSemana(db, actor, input, now, (tx, r) => {
    const n = r.siguenAbiertos.length;
    const quedan = n === 0 ? '' : ` (${n} ${n === 1 ? 'día sigue abierto' : 'días siguen abiertos'}: alguien ya reservó o espera lugar)`;
    return logAudit(tx, {
      actorId: e.id,
      action: 'semana.abrir_deshacer',
      entity: 'dia',
      entityId: r.lunes,
      summary: `Deshizo abrir antes la semana del ${dayMonth(r.lunes)}${quedan}`,
    });
  });
}
