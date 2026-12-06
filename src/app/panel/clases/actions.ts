'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { db } from '@/db';
import type { ActionResult } from '@/lib/action-result';
import { isRealDate } from '@/lib/booking/time';
import { cambiarCoach, cancelarClase, cerrarDia, moverClase } from '@/lib/equipo/clases';
import { claseParaEquipo, diaParaEquipo } from '@/lib/equipo/dia';
import { entregaDeAvisos } from '@/lib/equipo/entrega';
import { pasarLista } from '@/lib/equipo/lista';
import { guardarNota } from '@/lib/equipo/nota';
import { buscarAlumnas, cambiarPorAlumna, cancelarPorAlumna, reservarPorAlumna } from '@/lib/equipo/reservas';
import { entrada, id, idAlumna, motivo, runEquipoAction, runEquipoRead } from '@/lib/equipo/sesion';

/*
 * Acciones del panel para las clases (sin páginas todavía). Solo traducen: sesión → `Equipo` → servicio → ActionResult.
 * Leer usa a la persona que se ve («Ver como» incluido, con `permisosParaLeer`); guardar, la cuenta real. Cada servicio
 * revisa su permiso; aquí solo se revisa la forma de lo que llega (zod). Sin `export type`: un archivo 'use server'
 * solo exporta funciones async.
 */

const fecha = z.string().refine(isRealDate);
const opcionalId = z.union([id, z.literal(''), z.null()]).optional().transform((v) => v || undefined);

const entregaSchema = z.object({ classId: id, tipo: z.enum(['clase_cancelada', 'clase_movida', 'coach_cambiada']) });
const listaSchema = z.object({ bookingId: id, mark: z.enum(['llego', 'falta', 'sin_marcar']) });
// La nota mide su largo en el servicio (después de recortar); aquí solo se frena lo que no es texto o es enorme.
const notaSchema = z.object({ classId: id, text: z.string().max(4000).optional().default('') });
const cancelarSchema = z.object({ classId: id, reason: motivo });
// Hasta 50 clases elegidas: un día del estudio tiene unas cuantas.
const cerrarDiaSchema = z.object({ date: fecha, classIds: z.array(id).max(50).optional(), reason: motivo });
const moverSchema = z.object({ classId: id, time: z.string().min(1).max(5) });
const coachSchema = z.object({ classId: id, coachId: id });
const reservarSchema = z.object({ studentId: idAlumna, classId: id, reformerId: opcionalId });
const cambiarSchema = z.object({ studentId: idAlumna, bookingId: id, toClassId: id, reformerId: opcionalId });
const cancelarPorAlumnaSchema = z.object({ studentId: idAlumna, bookingId: id, expected: z.enum(['a_tiempo', 'tarde']) });

/** Después de guardar, el panel se vuelve a leer (en una acción, `revalidatePath` refresca lo que se está viendo). */
const refrescar = <T>(r: ActionResult<T>) => {
  if (r.ok) revalidatePath('/panel', 'layout');
  return r;
};

export async function diaAction(date: string) {
  return runEquipoRead(async (e) => diaParaEquipo(db, e, entrada(fecha, date), new Date()));
}
export async function claseAction(classId: string) {
  return runEquipoRead(async (e) => claseParaEquipo(db, e, entrada(id, classId), new Date()));
}
export async function entregaAction(input: { classId: string; tipo: 'clase_cancelada' | 'clase_movida' | 'coach_cambiada' }) {
  return runEquipoRead(async (e) => entregaDeAvisos(db, e, entrada(entregaSchema, input), new Date()));
}
export async function buscarAlumnasAction(q: string) {
  // Las primeras 80 letras (por letras, para no partir un emoji), sin armar un arreglo con todo lo que llegue.
  return runEquipoRead(async (e) => buscarAlumnas(db, e, [...entrada(z.string(), q).slice(0, 400)].slice(0, 80).join('')));
}

export async function pasarListaAction(input: { bookingId: string; mark: 'llego' | 'falta' | 'sin_marcar' }) {
  return refrescar(await runEquipoAction(async (e) => pasarLista(db, e, entrada(listaSchema, input), new Date())));
}
export async function guardarNotaAction(input: { classId: string; text: string }) {
  return refrescar(await runEquipoAction(async (e) => guardarNota(db, e, entrada(notaSchema, input), new Date())));
}
export async function cancelarClaseAction(input: { classId: string; reason?: string }) {
  return refrescar(await runEquipoAction(async (e) => cancelarClase(db, e, entrada(cancelarSchema, input), new Date())));
}
export async function cerrarDiaAction(input: { date: string; classIds?: string[]; reason?: string }) {
  return refrescar(await runEquipoAction(async (e) => cerrarDia(db, e, entrada(cerrarDiaSchema, input), new Date())));
}
export async function moverClaseAction(input: { classId: string; time: string }) {
  return refrescar(await runEquipoAction(async (e) => moverClase(db, e, entrada(moverSchema, input), new Date())));
}
export async function cambiarCoachAction(input: { classId: string; coachId: string }) {
  return refrescar(await runEquipoAction(async (e) => cambiarCoach(db, e, entrada(coachSchema, input), new Date())));
}
export async function reservarPorAlumnaAction(input: { studentId: string; classId: string; reformerId?: string }) {
  return refrescar(await runEquipoAction(async (e) => reservarPorAlumna(db, e, entrada(reservarSchema, input), new Date())));
}
export async function cambiarPorAlumnaAction(input: { studentId: string; bookingId: string; toClassId: string; reformerId?: string }) {
  return refrescar(await runEquipoAction(async (e) => cambiarPorAlumna(db, e, entrada(cambiarSchema, input), new Date())));
}
/** Si se hizo tarde mientras la pantalla preguntaba «a tiempo», devuelve `code: 'ya_es_tarde'` para volver a preguntar. */
export async function cancelarPorAlumnaAction(input: { studentId: string; bookingId: string; expected: 'a_tiempo' | 'tarde' }) {
  return refrescar(await runEquipoAction(async (e) => cancelarPorAlumna(db, e, entrada(cancelarPorAlumnaSchema, input), new Date())));
}
