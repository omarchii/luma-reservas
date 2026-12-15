'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { db } from '@/db';
import type { ActionResult } from '@/lib/action-result';
import { isRealDate } from '@/lib/booking/time';
import { alumnaPorCorreo, corregirDatos, darDeAlta, datosCambioSchema, datosSchema } from '@/lib/equipo/alumna-datos';
import { listaAlumnas } from '@/lib/equipo/alumnas';
import { fichaAlumna } from '@/lib/equipo/ficha';
import { historialAlumna } from '@/lib/equipo/historial';
import { recibirAlumna } from '@/lib/equipo/llegada';
import { guardarNotaAlumna } from '@/lib/equipo/nota-alumna';
import { paquetesParaVender } from '@/lib/equipo/para-vender';
import { DIAS_VENCIDO, MOTIVOS_AJUSTAR, MOTIVOS_DEVOLVER, QUEDAN_MAX, ajustarPaquete, deshacerCambio, devolverClase } from '@/lib/equipo/saldo';
import { FILTROS } from '@/lib/equipo/senas';
import { entrada, id, idAlumna, runEquipoAction, runEquipoRead, texto } from '@/lib/equipo/sesion';
import { darDeAltaConPaquete, paqueteSchema, venderPaquete } from '@/lib/equipo/ventas';

/*
 * Acciones del panel para Alumnas (sin páginas todavía). Solo traducen: sesión → `Equipo` → servicio → ActionResult. Leer
 * usa a la persona que se ve («Ver como», con `permisosParaLeer`: lo de salud solo si la cuenta real lo puede ver); guardar,
 * la cuenta real. Cada servicio revisa su permiso; aquí solo la forma de lo que llega (zod). Sin `export type`: un archivo
 * 'use server' solo exporta funciones async.
 */

const opcionalId = z.union([id, z.literal(''), z.null()]).optional().transform((v) => v || undefined);
const listaSchema = z.object({ filtro: z.enum(FILTROS), q: texto.max(200).optional().default('') });
// `altaId` (uuid que genera la pantalla al abrir «Alumna nueva») hace que el doble envío sin paquete devuelva la misma alumna;
// con paquete, eso lo hace el `ventaId` del paquete (C3).
const altaSchema = z.object({ altaId: id, datos: datosSchema, paquete: paqueteSchema.optional() });
const corregirSchema = z.object({ studentId: idAlumna }).and(datosCambioSchema);
const venderSchema = z.object({ studentId: idAlumna }).and(paqueteSchema);
const recibirSchema = z.object({
  classId: id,
  reformerId: opcionalId,
  // C12: con `discriminatedUnion`, el error de un campo de la nueva llega con su ruta (`alumna.datos.phone`); con `union`,
  // zod 4 da `invalid_union` en `['alumna']` y la pantalla no sabría qué marcar. Se traduce a la forma del servicio.
  alumna: z
    .discriminatedUnion('tipo', [z.object({ tipo: z.literal('existe'), studentId: idAlumna }), z.object({ tipo: z.literal('nueva'), datos: datosSchema })])
    .transform((a) => (a.tipo === 'existe' ? { studentId: a.studentId } : { nueva: a.datos })),
  paquete: paqueteSchema.optional(),
  llegada: z.boolean(),
});
const devolverSchema = z.object({
  studentId: idAlumna,
  bookingId: id,
  motivo: z.enum(MOTIVOS_DEVOLVER),
  dias: z.union([z.literal(DIAS_VENCIDO[0]), z.literal(DIAS_VENCIDO[1]), z.literal(DIAS_VENCIDO[2])]).optional(),
});
const ajustarSchema = z.object({
  studentId: idAlumna,
  packageId: id,
  quedan: z.number().int().min(0).max(QUEDAN_MAX).optional(),
  vence: z.string().refine(isRealDate).optional(),
  motivo: z.enum(MOTIVOS_AJUSTAR),
  // Lo que la hoja vio al abrir (caso 16 del dinero): obligatorio desde la pantalla, para que una ficha vieja no regale clases.
  vio: z.object({ quedan: z.number().int().min(0).max(QUEDAN_MAX).nullable(), vence: z.string().refine(isRealDate) }),
});
const deshacerSchema = z.object({ studentId: idAlumna, adjustmentId: id });
// La nota mide su largo en el servicio (después de recortar); aquí solo se frena lo que no es texto o es enorme.
const notaSchema = z.object({ studentId: idAlumna, text: texto.max(4000) });
const correoSchema = texto.max(254);
// La alumna nueva (alta, «Llegó sin reserva» con una nueva) aún no tiene id: `null`.
const paraVenderSchema = idAlumna.nullable();

/** Después de guardar, el panel se vuelve a leer (en una acción, `revalidatePath` refresca lo que se está viendo). */
const refrescar = <T>(r: ActionResult<T>) => {
  if (r.ok) revalidatePath('/panel', 'layout');
  return r;
};

export async function listaAlumnasAction(input: { filtro: string; q?: string }) {
  return runEquipoRead(async (e) => listaAlumnas(db, e, entrada(listaSchema, input), new Date()), 'listaAlumnasAction');
}
/**
 * Lo que la pantalla que no cargó (`error.tsx`, que no recibe nada del servidor) necesita saber para pintar la cabeza como la
 * lista (apartados A, punto 4): si sale «Alumna nueva». Con la persona que se ve, como la página.
 */
export async function puedeEnAlumnasAction() {
  return runEquipoRead(async (e) => ({ alta: e.permissions.has('alumnas.alta') }), 'puedeEnAlumnasAction');
}
export async function fichaAlumnaAction(studentId: string) {
  return runEquipoRead(async (e) => fichaAlumna(db, e, entrada(idAlumna, studentId), new Date()), 'fichaAlumnaAction');
}
export async function historialAlumnaAction(studentId: string) {
  return runEquipoRead(async (e) => historialAlumna(db, e, entrada(idAlumna, studentId), new Date()), 'historialAlumnaAction');
}
/** Para «Abrir su ficha» cuando el correo ya existe (`code: 'correo_existe'`). */
export async function alumnaPorCorreoAction(email: string) {
  return runEquipoRead(async (e) => alumnaPorCorreo(db, e, entrada(correoSchema, email)), 'alumnaPorCorreoAction');
}
/**
 * Los paquetes que se pueden vender y qué puede la persona (vender, cortesía, dar de alta), sin abrir la ficha: el alta,
 * «Llegó sin reserva» y «Vender y reservar». Con `null`, la alumna nueva. Solo lee: no refresca.
 */
export async function paquetesParaVenderAction(studentId: string | null) {
  return runEquipoRead(async (e) => paquetesParaVender(db, e, entrada(paraVenderSchema, studentId)), 'paquetesParaVenderAction');
}

/** «Alumna nueva»: con paquete o «Sin paquete por ahora». Si el correo ya existe: `code: 'correo_existe'`, campo `email`. */
export async function darDeAltaAction(input: unknown) {
  return refrescar(
    await runEquipoAction(async (e) => {
      const v = entrada(altaSchema, input);
      return v.paquete
        ? darDeAltaConPaquete(db, e, { datos: v.datos, paquete: v.paquete }, new Date())
        : darDeAlta(db, e, { altaId: v.altaId, datos: v.datos }, new Date());
    }, 'darDeAltaAction'),
  );
}
export async function corregirDatosAction(input: unknown) {
  return refrescar(await runEquipoAction(async (e) => corregirDatos(db, e, entrada(corregirSchema, input), new Date()), 'corregirDatosAction'));
}
/** Vender un paquete (sin «Deshacer»: quitar una venta es devolver dinero, Caja). El doble envío devuelve la misma venta. */
export async function venderPaqueteAction(input: unknown) {
  return refrescar(await runEquipoAction(async (e) => venderPaquete(db, e, entrada(venderSchema, input), new Date()), 'venderPaqueteAction'));
}
/** «Llegó sin reserva» (`llegada: true`) y reservarle a una alumna sin clases con su paquete (`llegada: false`). */
export async function recibirAlumnaAction(input: unknown) {
  return refrescar(await runEquipoAction(async (e) => recibirAlumna(db, e, entrada(recibirSchema, input), new Date()), 'recibirAlumnaAction'));
}
export async function devolverClaseAction(input: { studentId: string; bookingId: string; motivo: string; dias?: number }) {
  return refrescar(await runEquipoAction(async (e) => devolverClase(db, e, entrada(devolverSchema, input), new Date()), 'devolverClaseAction'));
}
export async function ajustarPaqueteAction(input: { studentId: string; packageId: string; quedan?: number; vence?: string; motivo: string; vio: { quedan: number | null; vence: string } }) {
  return refrescar(await runEquipoAction(async (e) => ajustarPaquete(db, e, entrada(ajustarSchema, input), new Date()), 'ajustarPaqueteAction'));
}
export async function deshacerCambioAction(input: { studentId: string; adjustmentId: string }) {
  return refrescar(await runEquipoAction(async (e) => deshacerCambio(db, e, entrada(deshacerSchema, input), new Date()), 'deshacerCambioAction'));
}
export async function guardarNotaAlumnaAction(input: { studentId: string; text: string }) {
  return refrescar(await runEquipoAction(async (e) => guardarNotaAlumna(db, e, entrada(notaSchema, input), new Date()), 'guardarNotaAlumnaAction'));
}
