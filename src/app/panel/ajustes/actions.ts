'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { db } from '@/db';
import type { ActionResult } from '@/lib/action-result';
import { isRealDate } from '@/lib/booking/time';
import { guardarAbreDias, guardarHorario, leerHorario, vistaPreviaHorario } from '@/lib/equipo/horario';
import { agregarReformer, cambiarReformer, leerReformers, sacarDeUso, volverAUsar } from '@/lib/equipo/reformers';
import { entrada, id, runEquipoAction, runEquipoRead, texto } from '@/lib/equipo/sesion';

/*
 * Acciones del panel para Ajustes › El horario y Los reformers (sin páginas todavía). Solo traducen: sesión → `Equipo` →
 * servicio → ActionResult. Leer usa a la persona que se ve («Ver como», con `permisosParaLeer`); guardar, la cuenta real.
 * Cada servicio revisa su permiso (`horario.editar`) y la marca de su pieza: si alguien la cambió mientras, el resultado
 * trae `code: 'conflict'`, «Alguien cambió esto mientras lo veías.» y lo nuevo en `actual`. Aquí solo se revisa la forma
 * de lo que llega (zod); las horas, la duración, `abreDias` y dónde está un reformer se miden en el servicio, que da el
 * mensaje claro. Sin `export type`: un archivo 'use server' solo exporta funciones async.
 */

const fecha = z.string().refine(isRealDate);
const marca = texto.min(1).max(200);
const turnoSchema = z.object({
  weekday: z.number().int().min(0).max(6),
  turno: z.enum(['manana', 'tarde']),
  desde: fecha,
  // Sin horas (quitar el turno) puede no venir; con horas, el servicio la pide.
  coachId: z
    .union([id, z.literal(''), z.null()])
    .optional()
    .transform((v) => v || null),
  horas: z.array(z.string().min(1).max(5)).max(24),
  durationMinutes: z.number().int().optional(),
});
const guardarHorarioSchema = turnoSchema.extend({ marca });
const abreDiasSchema = z.object({ abreDias: z.number().int(), marca });
// Dónde está mide su largo en el servicio (40 letras, después de recortar); aquí solo se frena lo que no es texto o es enorme.
const lugar = texto.max(400);
const agregarSchema = z.object({ label: lugar, numero: z.number().int().min(1).max(100_000) });
const cambiarSchema = z.object({ reformerId: id, label: lugar, marca });
const reformerSchema = z.object({ reformerId: id, marca });

type TurnoEntrada = { weekday: number; turno: 'manana' | 'tarde'; desde: string; coachId?: string | null; horas: string[]; durationMinutes?: number };

/** Después de guardar, el panel se vuelve a leer (en una acción, `revalidatePath` refresca lo que se está viendo). */
const refrescar = <T>(r: ActionResult<T>) => {
  if (r.ok) revalidatePath('/panel', 'layout');
  return r;
};

/** El horario por día y turno, con su marca, las fechas que se ofrecen, las coaches y `abreDias` con su marca. */
export async function horarioAction() {
  return runEquipoRead(async (e) => leerHorario(db, e, new Date()));
}
/** Qué le haría el cambio a las clases ya creadas, sin guardar nada. */
export async function vistaPreviaHorarioAction(input: TurnoEntrada) {
  return runEquipoRead(async (e) => vistaPreviaHorario(db, e, entrada(turnoSchema, input), new Date()));
}
export async function guardarHorarioAction(input: TurnoEntrada & { marca: string }) {
  return refrescar(await runEquipoAction(async (e) => guardarHorario(db, e, entrada(guardarHorarioSchema, input), new Date())));
}
export async function guardarAbreDiasAction(input: { abreDias: number; marca: string }) {
  return refrescar(await runEquipoAction(async (e) => guardarAbreDias(db, e, entrada(abreDiasSchema, input), new Date())));
}
/** Los reformers, cada uno con su marca; cuántos en uso y el número del que se agregaría. */
export async function reformersAction() {
  return runEquipoRead(async (e) => leerReformers(db, e, new Date()));
}
/** `numero` es el que enseñó la hoja («Agregar el reformer 6»): si ya no es el que sigue, choca. */
export async function agregarReformerAction(input: { label: string; numero: number }) {
  return refrescar(await runEquipoAction(async (e) => agregarReformer(db, e, entrada(agregarSchema, input), new Date())));
}
export async function cambiarReformerAction(input: { reformerId: string; label: string; marca: string }) {
  return refrescar(await runEquipoAction(async (e) => cambiarReformer(db, e, entrada(cambiarSchema, input), new Date())));
}
export async function sacarDeUsoAction(input: { reformerId: string; marca: string }) {
  return refrescar(await runEquipoAction(async (e) => sacarDeUso(db, e, entrada(reformerSchema, input), new Date())));
}
export async function volverAUsarAction(input: { reformerId: string; marca: string }) {
  return refrescar(await runEquipoAction(async (e) => volverAUsar(db, e, entrada(reformerSchema, input), new Date())));
}
