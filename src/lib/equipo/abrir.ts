import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { teamMember } from '@/db/schema';
import { logAudit } from '@/lib/audit';
import { abrirClaseSola, abrirDia, abrirSemana, cerrarClaseSola, deshacerSemana } from '@/lib/booking/abrir-dias';
import type { PuestaAlDia, ResumenCambio } from '@/lib/booking/horario-cambio';
import { abrirClase, deshacerClaseExtra } from '@/lib/booking/clase-extra';
import { coachShortName } from '@/lib/booking/coach-name';
import { dayLabelShort, dayMonth, laHora, studioTime } from '@/lib/booking/time';
import { joinEs } from '@/lib/text';
import { puedeAbrir, type Equipo } from './acceso';

/*
 * «Abrir una clase o un día antes» desde el panel (sección 12 de la spec; plan de la 2b, decisiones 5 y 7): todo pide
 * `clases.abrir` y `clases.ver_todas` (`puedeAbrir`) y deja su renglón en la bitácora, en la misma transacción.
 * Resúmenes en tercera persona, sin alumnas.
 */

const cuando = (c: { localDate: string; startsAt: Date }) => `${dayMonth(c.localDate)} a ${laHora(studioTime(c.startsAt))}`;

/**
 * Abre una clase extra en un hueco (decisión 7). Como «Cerrar este día», pide también «Ver todas las clases»: busca el
 * hueco entre las clases de todo el estudio (`puedeAbrir`).
 */
export async function abrirClaseEquipo(db: Db, e: Equipo, input: { date: string; time: string; coachId: string; durationMinutes?: number }, now: Date) {
  const actor = puedeAbrir(e);
  return abrirClase(db, actor, input, now, async (tx, cls) => {
    const [coach] = await tx.select({ name: teamMember.name }).from(teamMember).where(eq(teamMember.id, cls.coachId));
    await logAudit(tx, {
      actorId: e.id,
      action: 'clase.abrir',
      entity: 'clase',
      entityId: cls.id,
      summary: `Agregó una clase extra el ${cuando(cls)} con ${coachShortName(coach.name)}`,
    });
  });
}

/** «Deshacer» una clase extra que nadie ha reservado ni espera. */
export async function deshacerClaseExtraEquipo(db: Db, e: Equipo, input: { classId: string }, now: Date) {
  const actor = puedeAbrir(e);
  return deshacerClaseExtra(db, actor, input, now, (tx, cls) =>
    logAudit(tx, { actorId: e.id, action: 'clase.abrir_deshacer', entity: 'clase', entityId: cls.id, summary: `Deshizo la clase extra del ${cuando(cls)}` }),
  );
}

/**
 * «¿Abrir solo esta clase?» (crítica 1, F1): las alumnas la ven y la reservan aunque su día siga sin abrir. Pide lo mismo que
 * abrir un día (`puedeAbrir`). Un doble toque contesta `yaEstaba` y no deja otro renglón en la bitácora.
 */
export async function abrirClaseSolaEquipo(db: Db, e: Equipo, input: { classId: string }, now: Date) {
  const actor = puedeAbrir(e);
  return abrirClaseSola(db, actor, input, now, async (tx, cls) => {
    await logAudit(tx, { actorId: e.id, action: 'clase.abrir_sola', entity: 'clase', entityId: cls.id, summary: `Abrió antes la clase del ${cuando(cls)}` });
  });
}

/** «¿Cerrar esta clase?»: la abierta sola, sin reservas en pie ni espera activa, vuelve a «Sin abrir». */
export async function cerrarClaseSolaEquipo(db: Db, e: Equipo, input: { classId: string }, now: Date) {
  const actor = puedeAbrir(e);
  return cerrarClaseSola(db, actor, input, now, async (tx, cls) => {
    await logAudit(tx, { actorId: e.id, action: 'clase.cerrar_sola', entity: 'clase', entityId: cls.id, summary: `Cerró otra vez la clase del ${cuando(cls)}` });
  });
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
  const actor = puedeAbrir(e);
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
  const actor = puedeAbrir(e);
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

const RESUMEN: [keyof ResumenCambio, string, string][] = [
  ['mover', 'se mueve', 'se mueven'],
  ['coach', 'cambia de coach', 'cambian de coach'],
  ['cancelar', 'se cancela', 'se cancelan'],
  ['crear', 'se crea', 'se crean'],
];

/**
 * Lo que la puesta al día del «Deshacer» cambió, para la bitácora (revisión del caso 1 de Fable de la 2b, M1): esos
 * cambios no salen en la de «Guardar el horario», que se saltó esos días. Sin nada, vacío.
 */
function puestaAlDiaEnBitacora(p: PuestaAlDia): string {
  const partes = RESUMEN.filter(([k]) => p.resumen[k] > 0).map(([k, uno, varios]) => `${p.resumen[k]} ${p.resumen[k] === 1 ? uno : varios}`);
  const dia = (f: string) => dayLabelShort(f).toLowerCase();
  const piezas = [
    ...(partes.length > 0 ? [`lo puso al día con el horario (${joinEs(partes)})`] : []),
    ...p.horasQueNoEntraron.map((h) => `no entró la clase de ${laHora(h.hora)} del ${dia(h.fecha)}`),
    ...p.diasSinPonerAlDia.map((d) => `el ${dia(d.fecha)} se quedó como estaba (${d.motivo})`),
  ];
  return piezas.map((x) => `; ${x}`).join('');
}

/** «Deshacer» de la semana: cierra los días donde nadie reservó ni espera; la bitácora dice cuántos se quedan y qué cambió. */
export async function deshacerSemanaEquipo(db: Db, e: Equipo, input: { lote: string }, now: Date) {
  const actor = puedeAbrir(e);
  return deshacerSemana(db, actor, input, now, (tx, r) => {
    const n = r.siguenAbiertos.length;
    const quedan = n === 0 ? '' : ` (${n} ${n === 1 ? 'día sigue abierto' : 'días siguen abiertos'}: alguien ya reservó o espera lugar)`;
    return logAudit(tx, {
      actorId: e.id,
      action: 'semana.abrir_deshacer',
      entity: 'dia',
      entityId: r.lunes,
      summary: `Deshizo abrir antes la semana del ${dayMonth(r.lunes)}${quedan}${puestaAlDiaEnBitacora(r.puestaAlDia)}`,
    });
  });
}
