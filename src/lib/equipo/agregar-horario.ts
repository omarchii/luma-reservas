import type { Db, DbOrTx } from '@/db';
import { logAudit } from '@/lib/audit';
import { coachShortName } from '@/lib/booking/coach-name';
import { agregarAlHorario, choquesAgregarAlHorario, deshacerAgregarAlHorario, type DeshacerAgregar, type EntradaAgregar } from '@/lib/booking/horario-agregar';
import { dayLabelShort, laHora } from '@/lib/booking/time';
import { DIAS } from '@/lib/fechas-es';
import { puede, puedeAbrir, type Equipo } from './acceso';

/*
 * «Todos los lunes» desde Clases (crítica 1, F2): pide lo de agregar una clase (`puedeAbrir`: `clases.ver_todas` y
 * `clases.abrir`) y además `horario.editar` (spec §12). Deja su renglón en la bitácora, en la misma transacción.
 */

function puedeAgregarAlHorario(e: Equipo) {
  const actor = puedeAbrir(e);
  puede(e, 'horario.editar');
  return actor;
}

/** «los lunes», «los sábados». */
const losDias = (weekday: number) => {
  const d = DIAS[weekday];
  return `los ${d.endsWith('s') ? d : `${d}s`}`;
};
const desdeEl = (fecha: string) => `desde el ${dayLabelShort(fecha).toLowerCase()}`;

export async function agregarAlHorarioEquipo(db: Db, e: Equipo, input: EntradaAgregar, now: Date) {
  const actor = puedeAgregarAlHorario(e);
  return agregarAlHorario(db, actor, input, now, (tx, h) =>
    logAudit(tx, {
      actorId: e.id,
      action: 'horario.agregar',
      entity: 'horario',
      entityId: `${h.weekday}-${h.turno}`,
      summary: `Agregó al horario ${losDias(h.weekday)} a ${laHora(h.time)} con ${coachShortName(h.coach.name)} ${desdeEl(h.desde)}`,
    }),
  );
}

/** La vista previa de la hoja: lo que se quedaría como está y lo que no deja guardar. */
export async function choquesAgregarAlHorarioEquipo(db: DbOrTx, e: Equipo, input: EntradaAgregar, now: Date) {
  return choquesAgregarAlHorario(db, puedeAgregarAlHorario(e), input, now);
}

export async function deshacerAgregarAlHorarioEquipo(db: Db, e: Equipo, input: DeshacerAgregar, now: Date) {
  const actor = puedeAgregarAlHorario(e);
  return deshacerAgregarAlHorario(db, actor, input, now, (tx) =>
    logAudit(tx, {
      actorId: e.id,
      action: 'horario.agregar_deshacer',
      entity: 'horario',
      entityId: `${input.weekday}-${input.turno}`,
      summary: `Deshizo la clase de ${losDias(input.weekday)} a ${laHora(input.time)} ${desdeEl(input.desde)}`,
    }),
  );
}
