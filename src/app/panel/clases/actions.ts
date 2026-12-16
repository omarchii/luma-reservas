'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { db } from '@/db';
import type { ActionResult } from '@/lib/action-result';
import { isRealDate } from '@/lib/booking/time';
import { abrirClaseEquipo, abrirClaseSolaEquipo, abrirDiaEquipo, abrirSemanaEquipo, cerrarClaseSolaEquipo, deshacerClaseExtraEquipo, deshacerSemanaEquipo } from '@/lib/equipo/abrir';
import { alumnaDeLaClase } from '@/lib/equipo/alumna-clase';
import { cambiarCoach, cancelarClase, cerrarDia, moverClase, reabrirDia } from '@/lib/equipo/clases';
import { coachesParaClase } from '@/lib/equipo/coaches-clase';
import { cuadroAbrirClase } from '@/lib/equipo/cuadro-abrir';
import { claseParaEquipo, diaParaEquipo } from '@/lib/equipo/dia';
import { TIPOS_AVISO_CLASE, entregaDeAvisos, type TipoAvisoClase } from '@/lib/equipo/entrega';
import { conSinEnterarse } from '@/lib/equipo/inicio/te-esperan';
import { pasarLista } from '@/lib/equipo/lista';
import { guardarNota } from '@/lib/equipo/nota';
import { paraMover } from '@/lib/equipo/para-mover';
import { buscarAlumnas, cambiarPorAlumna, cancelarPorAlumna, cancelarTardeYRegresar, quedanAlumnas, reservarPorAlumna } from '@/lib/equipo/reservas';
import { DIAS_VENCIDO, MOTIVOS_DEVOLVER } from '@/lib/equipo/saldo';
import { diasCerradosDeLaSemana, semanaParaEquipo } from '@/lib/equipo/semana';
import { entrada, id, idAlumna, motivo, runEquipoAction, runEquipoRead, texto } from '@/lib/equipo/sesion';
import { ventanaDeDias } from '@/lib/panel/clases/ventana';
// «Todos los lunes» (crítica 1, F2): imports en renglones propios, para no tocar los de arriba.
import type { DeshacerAgregar } from '@/lib/booking/horario-agregar';
import { agregarAlHorarioEquipo, choquesAgregarAlHorarioEquipo, deshacerAgregarAlHorarioEquipo } from '@/lib/equipo/agregar-horario';
import { marca } from '@/lib/equipo/sesion';
import { conLaWeb } from '@/lib/publish/con-la-web';
import { horarioSaleEnLaWeb } from '@/lib/publish/reconstruir';

/*
 * Acciones del panel para las clases (sin páginas todavía). Solo traducen: sesión → `Equipo` → servicio → ActionResult.
 * Leer usa a la persona que se ve («Ver como» incluido, con `permisosParaLeer`); guardar, la cuenta real. Cada servicio
 * revisa su permiso; aquí solo se revisa la forma de lo que llega (zod). Sin `export type`: un archivo 'use server'
 * solo exporta funciones async.
 */

const fecha = z.string().refine(isRealDate);
const opcionalId = z.union([id, z.literal(''), z.null()]).optional().transform((v) => v || undefined);

const entregaSchema = z.object({ classId: id, tipo: z.enum(TIPOS_AVISO_CLASE) });
const listaSchema = z.object({ bookingId: id, mark: z.enum(['llego', 'falta', 'sin_marcar']) });
// La nota mide su largo en el servicio (después de recortar); aquí solo se frena lo que no es texto o es enorme.
const notaSchema = z.object({ classId: id, text: texto.max(4000).optional().default('') });
// `soloSinEmpezar`: lo manda «Cancelar toda la clase» del Inicio (F9); Clases no (`cancelClass`).
const cancelarSchema = z.object({ classId: id, reason: motivo, soloSinEmpezar: z.literal(true).optional() });
// Qué se cierra o se vuelve a abrir (decisiones 8 y 9 del plan de la 2b): el día entero, la mañana o la tarde.
const parte = z.enum(['dia', 'manana', 'tarde']);
// Hasta 50 clases elegidas: un día del estudio tiene unas cuantas. `parte` dice qué se cerró (sin ella, el día). `todas`: las
// elegidas son todas las que la hoja enseñó; si ya hay otra, no se cierra.
const cerrarDiaSchema = z.object({ date: fecha, classIds: z.array(id).max(50).optional(), todas: z.boolean().optional(), reason: motivo, parte: parte.default('dia') });
const quedanSchema = z.object({ ids: z.array(idAlumna).max(20), fecha });
const moverSchema = z.object({ classId: id, time: z.string().min(1).max(5) });
const coachSchema = z.object({ classId: id, coachId: id });
const reservarSchema = z.object({ studentId: idAlumna, classId: id, reformerId: opcionalId });
const cambiarSchema = z.object({ studentId: idAlumna, bookingId: id, toClassId: id, reformerId: opcionalId });
const cancelarPorAlumnaSchema = z.object({ studentId: idAlumna, bookingId: id, expected: z.enum(['a_tiempo', 'tarde']) });
// La hora (en punto, de 6:00 AM a 9:00 PM) y la duración se revisan en el servicio, con su mensaje y su campo.
const abrirClaseSchema = z.object({ date: fecha, time: z.string().min(1).max(5), coachId: id, durationMinutes: z.number().int().optional() });
const claseIdSchema = z.object({ classId: id });
const abrirDiaSchema = z.object({ fecha, conIntermedios: z.boolean() });
const abrirSemanaSchema = z.object({ lunes: fecha });
const deshacerSemanaSchema = z.object({ lote: id });
const reabrirSchema = z.object({ date: fecha, parte });
// Como `devolverSchema` de Alumnas: `dias` solo con el paquete vencido (el servicio dice si hace falta).
const cancelarTardeYRegresarSchema = z.object({
  studentId: idAlumna,
  bookingId: id,
  motivo: z.enum(MOTIVOS_DEVOLVER),
  dias: z.union([z.literal(DIAS_VENCIDO[0]), z.literal(DIAS_VENCIDO[1]), z.literal(DIAS_VENCIDO[2])]).optional(),
});
const alumnaDeLaClaseSchema = z.object({ classId: id, bookingId: id });

/** Después de guardar, el panel se vuelve a leer (en una acción, `revalidatePath` refresca lo que se está viendo). */
const refrescar = <T>(r: ActionResult<T>) => {
  if (r.ok) revalidatePath('/panel', 'layout');
  return r;
};

export async function diaAction(date: string) {
  return runEquipoRead(async (e) => diaParaEquipo(db, e, entrada(fecha, date), new Date()), 'diaAction');
}
/** Junto con el día, en Clases: qué días de su semana están cerrados enteros (crítica 1, decisión 1: los siete días no les dicen «Sin abrir»). */
export async function diasCerradosAction(date: string) {
  return runEquipoRead(async (e) => diasCerradosDeLaSemana(db, e, entrada(fecha, date), new Date()), 'diasCerradosAction');
}
export async function claseAction(classId: string) {
  return runEquipoRead(async (e) => {
    const ahora = new Date();
    return conSinEnterarse(db, e, await claseParaEquipo(db, e, entrada(id, classId), ahora), ahora);
  }, 'claseAction');
}
export async function entregaAction(input: { classId: string; tipo: TipoAvisoClase }) {
  return runEquipoRead(async (e) => entregaDeAvisos(db, e, entrada(entregaSchema, input), new Date()), 'entregaAction');
}
/** Con `paraEl` (el día de la clase), cada una trae cuántas clases le quedan para ese día. */
export async function buscarAlumnasAction(q: string, paraEl?: string) {
  // Las primeras 80 letras (por letras, para no partir un emoji), sin armar un arreglo con todo lo que llegue.
  return runEquipoRead(async (e) => buscarAlumnas(db, e, [...entrada(texto, q).slice(0, 400)].slice(0, 80).join(''), entrada(fecha.optional(), paraEl)), 'buscarAlumnasAction');
}
/** Cuántas clases le quedan a cada una para ese día, sin buscarlas. */
export async function quedanAction(input: { ids: string[]; fecha: string }) {
  return runEquipoRead(async (e) => {
    const p = entrada(quedanSchema, input);
    return quedanAlumnas(db, e, p.ids, p.fecha);
  }, 'quedanAction');
}
/** Lo que pide «Mover la clase»: las clases de su día y a cuántas se les avisaría. */
export async function paraMoverAction(classId: string) {
  return runEquipoRead(async (e) => paraMover(db, e, entrada(id, classId), new Date()), 'paraMoverAction');
}
/** La semana de Clases (de lunes a sábado; el domingo si trae): `lunes` es el lunes de esa semana. */
export async function semanaAction(lunes: string) {
  return runEquipoRead(async (e) => semanaParaEquipo(db, e, entrada(fecha, lunes), new Date()), 'semanaAction');
}
/** El cuadro «Abrir una clase» de ese día (celular y computadora): las 16 horas, las de siempre, las tachadas, quién da la mañana y la tarde, las coaches y el cupo. */
export async function cuadroAbrirAction(dia: string) {
  return runEquipoRead(async (e) => cuadroAbrirClase(db, e, entrada(fecha, dia), new Date()), 'cuadroAbrirAction');
}
/** «¿Quién da la clase?»: cómo está la clase ahora y las instructoras que pueden darla, con lo que dan ese día (pide `clases.coach`). */
export async function coachesDeLaClaseAction(classId: string) {
  return runEquipoRead(async (e) => coachesParaClase(db, e, entrada(id, classId), new Date()), 'coachesDeLaClaseAction');
}
/** La alumna desde la clase: su paquete; su teléfono y su salud, según el permiso de quien la ve. */
export async function alumnaDeLaClaseAction(input: { classId: string; bookingId: string }) {
  return runEquipoRead(async (e) => alumnaDeLaClase(db, e, entrada(alumnaDeLaClaseSchema, input), new Date()), 'alumnaDeLaClaseAction');
}
/** Los días que Clases recorre en celular y cómo está cada uno (hoy, hasta dónde ven las alumnas, abiertos antes, armado). */
export async function ventanaDeDiasAction() {
  return runEquipoRead(async (e) => ventanaDeDias(db, e, new Date()), 'ventanaDeDiasAction');
}

export async function pasarListaAction(input: { bookingId: string; mark: 'llego' | 'falta' | 'sin_marcar' }) {
  return refrescar(await runEquipoAction(async (e) => pasarLista(db, e, entrada(listaSchema, input), new Date()), 'pasarListaAction'));
}
export async function guardarNotaAction(input: { classId: string; text: string }) {
  return refrescar(await runEquipoAction(async (e) => guardarNota(db, e, entrada(notaSchema, input), new Date()), 'guardarNotaAction'));
}
export async function cancelarClaseAction(input: { classId: string; reason?: string; soloSinEmpezar?: true }) {
  return refrescar(await runEquipoAction(async (e) => cancelarClase(db, e, entrada(cancelarSchema, input), new Date()), 'cancelarClaseAction'));
}
export async function cerrarDiaAction(input: { date: string; classIds?: string[]; todas?: boolean; reason?: string; parte?: 'dia' | 'manana' | 'tarde' }) {
  return refrescar(await runEquipoAction(async (e) => cerrarDia(db, e, entrada(cerrarDiaSchema, input), new Date()), 'cerrarDiaAction'));
}
export async function moverClaseAction(input: { classId: string; time: string }) {
  return refrescar(await runEquipoAction(async (e) => moverClase(db, e, entrada(moverSchema, input), new Date()), 'moverClaseAction'));
}
export async function cambiarCoachAction(input: { classId: string; coachId: string }) {
  return refrescar(await runEquipoAction(async (e) => cambiarCoach(db, e, entrada(coachSchema, input), new Date()), 'cambiarCoachAction'));
}
export async function reservarPorAlumnaAction(input: { studentId: string; classId: string; reformerId?: string }) {
  return refrescar(await runEquipoAction(async (e) => reservarPorAlumna(db, e, entrada(reservarSchema, input), new Date()), 'reservarPorAlumnaAction'));
}
export async function cambiarPorAlumnaAction(input: { studentId: string; bookingId: string; toClassId: string; reformerId?: string }) {
  return refrescar(await runEquipoAction(async (e) => cambiarPorAlumna(db, e, entrada(cambiarSchema, input), new Date()), 'cambiarPorAlumnaAction'));
}
/** Si se hizo tarde mientras la pantalla preguntaba «a tiempo», devuelve `code: 'ya_es_tarde'` para volver a preguntar. */
export async function cancelarPorAlumnaAction(input: { studentId: string; bookingId: string; expected: 'a_tiempo' | 'tarde' }) {
  return refrescar(await runEquipoAction(async (e) => cancelarPorAlumna(db, e, entrada(cancelarPorAlumnaSchema, input), new Date()), 'cancelarPorAlumnaAction'));
}
/** Abrir una clase aparte (extra) a cualquier hora en punto de 6:00 AM a 9:00 PM. Si el día ya lo ven las alumnas, se reserva desde ese momento. */
export async function abrirClaseAction(input: { date: string; time: string; coachId: string; durationMinutes?: number }) {
  return refrescar(await runEquipoAction(async (e) => abrirClaseEquipo(db, e, entrada(abrirClaseSchema, input), new Date()), 'abrirClaseAction'));
}
/** «Deshacer» de la clase que se acaba de abrir: solo si nadie la ha reservado ni está en su lista de espera. */
export async function deshacerClaseExtraAction(input: { classId: string }) {
  return refrescar(await runEquipoAction(async (e) => deshacerClaseExtraEquipo(db, e, entrada(claseIdSchema, input), new Date()), 'deshacerClaseExtraAction'));
}
/** «¿Abrir solo esta clase?» (crítica 1, F1). Ya abierta, `{ yaEstaba: true }` sin error. */
export async function abrirClaseSolaAction(input: { classId: string }) {
  return refrescar(await runEquipoAction(async (e) => abrirClaseSolaEquipo(db, e, entrada(claseIdSchema, input), new Date()), 'abrirClaseSolaAction'));
}
/** «¿Cerrar esta clase?»: solo sin reservas en pie ni espera activa. Ya cerrada, `{ yaEstaba: true }` sin error. */
export async function cerrarClaseSolaAction(input: { classId: string }) {
  return refrescar(await runEquipoAction(async (e) => cerrarClaseSolaEquipo(db, e, entrada(claseIdSchema, input), new Date()), 'cerrarClaseSolaAction'));
}
/** «Abrir ya» un día que las alumnas aún no ven; con `conIntermedios`, también los de en medio. */
export async function abrirDiaAction(input: { fecha: string; conIntermedios: boolean }) {
  return refrescar(await runEquipoAction(async (e) => abrirDiaEquipo(db, e, entrada(abrirDiaSchema, input), new Date()), 'abrirDiaAction'));
}
/** «Abrir ya toda la semana»: devuelve el `lote` para su «Deshacer». */
export async function abrirSemanaAction(input: { lunes: string }) {
  return refrescar(await runEquipoAction(async (e) => abrirSemanaEquipo(db, e, entrada(abrirSemanaSchema, input), new Date()), 'abrirSemanaAction'));
}
/** «Deshacer» de la semana: cierra los días de ese lote sin reservas ni lista de espera; los demás siguen abiertos. */
export async function deshacerSemanaAction(input: { lote: string }) {
  return refrescar(await runEquipoAction(async (e) => deshacerSemanaEquipo(db, e, entrada(deshacerSemanaSchema, input), new Date()), 'deshacerSemanaAction'));
}
/** Volver a abrir lo que se cerró del día: el día entero, la mañana o la tarde. */
export async function reabrirAction(input: { date: string; parte: 'dia' | 'manana' | 'tarde' }) {
  return refrescar(await runEquipoAction(async (e) => reabrirDia(db, e, entrada(reabrirSchema, input), new Date()), 'reabrirAction'));
}
/**
 * Cancelar como tarde y regresar la clase, con su motivo, en un solo paso. Si ya no era tarde, `kind: 'a_tiempo'`. No trae
 * con qué deshacer (sin «Deshacer», tarea 9): `{ kind: 'tarde', quedan, vence }`.
 */
export async function cancelarTardeYRegresarAction(input: { studentId: string; bookingId: string; motivo: (typeof MOTIVOS_DEVOLVER)[number]; dias?: number }) {
  return refrescar(await runEquipoAction(async (e) => cancelarTardeYRegresar(db, e, entrada(cancelarTardeYRegresarSchema, input), new Date()), 'cancelarTardeYRegresarAction'));
}

// «Todos los lunes» (crítica 1, F2): lo de agregar una clase, sin duración (la del turno), y el vale de su «Deshacer».
const agregarAlHorarioSchema = z.object({ date: fecha, time: z.string().min(1).max(5), coachId: id });
const deshacerAgregarSchema = z.object({
  weekday: z.number().int().min(0).max(6),
  turno: z.enum(['manana', 'tarde']),
  time: z.string().min(1).max(5),
  desde: fecha,
  version: id.nullable(),
  slots: z.array(id).min(1).max(60),
  extra: id.nullable(),
  marca,
});
/**
 * «Todos los lunes»: la hora entra al horario de siempre (pide además `horario.editar`). Si empieza dentro de los próximos 7
 * días (lo que enseña la web), pide reconstruirla después de responder, como guardar el horario en Ajustes.
 */
export async function agregarAlHorarioAction(input: { date: string; time: string; coachId: string }) {
  return conLaWeb(
    refrescar(await runEquipoAction(async (e) => agregarAlHorarioEquipo(db, e, entrada(agregarAlHorarioSchema, input), new Date()), 'agregarAlHorarioAction')),
    (d) => horarioSaleEnLaWeb(d.desde, new Date()),
  );
}
/** Lo que la hoja dice antes de guardar «Todos los lunes»: las fechas que se quedan como están y lo que no deja guardar. */
export async function choquesAgregarAlHorarioAction(input: { date: string; time: string; coachId: string }) {
  return runEquipoRead(async (e) => choquesAgregarAlHorarioEquipo(db, e, entrada(agregarAlHorarioSchema, input), new Date()), 'choquesAgregarAlHorarioAction');
}
/** «Deshacer» de «Todos los lunes», con el vale que devolvió. */
export async function deshacerAgregarAlHorarioAction(input: DeshacerAgregar) {
  return conLaWeb(
    refrescar(await runEquipoAction(async (e) => deshacerAgregarAlHorarioEquipo(db, e, entrada(deshacerAgregarSchema, input), new Date()), 'deshacerAgregarAlHorarioAction')),
    (d) => horarioSaleEnLaWeb(d.desde, new Date()),
  );
}
