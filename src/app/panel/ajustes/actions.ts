'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { db } from '@/db';
import type { ActionResult } from '@/lib/action-result';
import { ICONOS_APP } from '@/lib/ajustes/icono';
import { isRealDate } from '@/lib/booking/time';
import { cuantasAceptaran } from '@/lib/equipo/alcance';
import { guardarAbreDias, guardarHorario, leerHorario, vistaPreviaHorario } from '@/lib/equipo/horario';
import { guardarIcono, leerIcono } from '@/lib/equipo/icono';
import { cambiarPaquete, cambioPaqueteSchema, crearPaquete, datosPaqueteSchema, eliminarPaquete, eliminarPaqueteSchema, leerPaquetes, ponerALaVenta, ventaPaqueteSchema } from '@/lib/equipo/paquetes';
import { avisarCambioRegla, cambiarRegla, leerPoliticas, vistaPreviaRegla } from '@/lib/equipo/politicas';
import { agregarReformer, cambiarReformer, leerReformers, previaSacar, sacarDeUso, volverAUsar } from '@/lib/equipo/reformers';
import { entrada, id, marca, runEquipoAction, runEquipoRead, texto } from '@/lib/equipo/sesion';
import { DOCUMENTOS, guardarTexto, leerTextos } from '@/lib/equipo/textos';
import { conLaWeb } from '@/lib/publish/con-la-web';
import { horarioSaleEnLaWeb } from '@/lib/publish/reconstruir';

/*
 * Acciones del panel para Ajustes › El horario y Los reformers. Solo traducen: sesión → `Equipo` →
 * servicio → ActionResult. Leer usa a la persona que se ve («Ver como», con `permisosParaLeer`); guardar, la cuenta real.
 * Cada servicio revisa su permiso (`horario.editar`) y la marca de su pieza: si alguien la cambió mientras, el resultado
 * trae `code: 'conflict'`, «Alguien cambió esto mientras lo veías.» y lo nuevo en `actual`. Aquí solo se revisa la forma
 * de lo que llega (zod); las horas, la duración, `abreDias` y dónde está un reformer se miden en el servicio, que da el
 * mensaje claro. Sin `export type`: un archivo 'use server' solo exporta funciones async.
 */

const fecha = z.string().refine(isRealDate);
const turnoSchema = z.object({
  weekday: z.number().int().min(0).max(6),
  turno: z.enum(['manana', 'tarde']),
  desde: fecha,
  // Cada hora con su coach (F3). Sin horas se quita el turno. Cuántas coaches caben lo revisa el servicio.
  horas: z.array(z.object({ hora: z.string().min(1).max(5), coachId: id })).max(24),
  durationMinutes: z.number().int().optional(),
});
const guardarHorarioSchema = turnoSchema.extend({ marca });
const abreDiasSchema = z.object({ abreDias: z.number().int(), marca });
// Dónde está mide su largo en el servicio (40 letras, después de recortar); aquí solo se frena lo que no es texto o es enorme.
const lugar = texto.max(400);
const agregarSchema = z.object({ label: lugar, numero: z.number().int().min(1).max(100_000) });
const cambiarSchema = z.object({ reformerId: id, label: lugar, marca });
const reformerSchema = z.object({ reformerId: id, marca });
const previaSacarSchema = z.object({ reformerId: id });
// `visto`: la marca de la vista previa que enseñó la hoja (`previaSacarAction`).
const sacarSchema = z.object({ reformerId: id, visto: marca });

type TurnoEntrada = { weekday: number; turno: 'manana' | 'tarde'; desde: string; horas: { hora: string; coachId: string }[]; durationMinutes?: number };

/** Después de guardar, el panel se vuelve a leer (en una acción, `revalidatePath` refresca lo que se está viendo). */
const refrescar = <T>(r: ActionResult<T>) => {
  if (r.ok) revalidatePath('/panel', 'layout');
  return r;
};

/** El horario por día y turno, con su marca, las fechas que se ofrecen, las coaches y `abreDias` con su marca. */
export async function horarioAction() {
  return runEquipoRead(async (e) => leerHorario(db, e, new Date()), 'horarioAction');
}
/** Qué le haría el cambio a las clases ya creadas, sin guardar nada. */
export async function vistaPreviaHorarioAction(input: TurnoEntrada) {
  return runEquipoRead(async (e) => vistaPreviaHorario(db, e, entrada(turnoSchema, input), new Date()), 'vistaPreviaHorarioAction');
}
/**
 * Si lo guardado empieza dentro de los próximos 7 días (lo que enseña la web), pide reconstruirla después de responder;
 * lo que empieza después lo pide el reloj el día que entra (N-1 de la revisión de la 2.6).
 */
export async function guardarHorarioAction(input: TurnoEntrada & { marca: string }) {
  return conLaWeb(
    refrescar(await runEquipoAction(async (e) => guardarHorario(db, e, entrada(guardarHorarioSchema, input), new Date()), 'guardarHorarioAction')),
    () => horarioSaleEnLaWeb(input.desde, new Date()),
  );
}
export async function guardarAbreDiasAction(input: { abreDias: number; marca: string }) {
  return refrescar(await runEquipoAction(async (e) => guardarAbreDias(db, e, entrada(abreDiasSchema, input), new Date()), 'guardarAbreDiasAction'));
}
/** Los reformers, cada uno con su marca; cuántos en uso y el número del que se agregaría. */
export async function reformersAction() {
  return runEquipoRead(async (e) => leerReformers(db, e, new Date()), 'reformersAction');
}
/** `numero` es el que enseñó la hoja («Agregar el reformer 6»): si ya no es el que sigue, choca. */
export async function agregarReformerAction(input: { label: string; numero: number }) {
  return refrescar(await runEquipoAction(async (e) => agregarReformer(db, e, entrada(agregarSchema, input), new Date()), 'agregarReformerAction'));
}
export async function cambiarReformerAction(input: { reformerId: string; label: string; marca: string }) {
  return refrescar(await runEquipoAction(async (e) => cambiarReformer(db, e, entrada(cambiarSchema, input), new Date()), 'cambiarReformerAction'));
}
/** La hoja «¿Sacar de uso…?» antes de confirmar: cuántas reservas pasan a otro reformer, cuántas se cancelan y `visto`. */
export async function previaSacarAction(input: { reformerId: string }) {
  return runEquipoRead(async (e) => previaSacar(db, e, entrada(previaSacarSchema, input).reformerId, new Date()), 'previaSacarAction');
}
/**
 * «Sí, sacarlo…» con el `visto` de la vista previa. Si ya lo sacaron, es el único en uso o lo que pasaría cambió, el
 * resultado trae `code: 'conflict'` y en `actual` la lista y la vista previa de ahora (`ChoqueSacar`).
 */
export async function sacarDeUsoAction(input: { reformerId: string; visto: string }) {
  return refrescar(await runEquipoAction(async (e) => sacarDeUso(db, e, entrada(sacarSchema, input), new Date()), 'sacarDeUsoAction'));
}
export async function volverAUsarAction(input: { reformerId: string; marca: string }) {
  return refrescar(await runEquipoAction(async (e) => volverAUsar(db, e, entrada(reformerSchema, input), new Date()), 'volverAUsarAction'));
}

/*
 * Ajustes de venta (plan de la 2b, rama 2): paquetes, políticas, textos legales e ícono. Paquetes y textos validan con el
 * esquema de su servicio (trae sus mensajes); aquí, políticas e ícono, solo la forma. Lo que sale en la web (paquetes, el
 * horario de siempre, Términos y Privacidad) pide reconstruirla después de responder (`conLaWeb`).
 */

const reglaSchema = z.object({
  clave: texto.max(60),
  valor: z.union([z.number(), z.boolean(), z.array(z.number()).max(50)]),
  marca,
  // «Cancela sin perder su clase» se sube desde un día (tarea 2b); el servicio revisa la fecha y da su mensaje.
  desde: texto.max(10).optional(),
});
const vistaPreviaSchema = z.object({ clave: texto.max(60), valor: z.number(), desde: texto.max(10).optional() });
const avisoReglaSchema = z.object({ clave: texto.max(60), marca });
/** Sin el carácter nulo en ningún texto del documento (Postgres no lo guarda) y de un tamaño razonable. */
const contenidoSchema = z.unknown().refine((v) => {
  const json = JSON.stringify(v ?? null);
  return !json.includes('\\u0000') && json.length <= 200_000;
});
const textoSchema = z.object({ documento: z.enum(DOCUMENTOS), tipo: z.enum(['correccion', 'fondo']), marca, contenido: contenidoSchema });
const iconoSchema = z.object({ icono: z.enum(ICONOS_APP), marca });

export async function paquetesAction() {
  return runEquipoRead(async (e) => leerPaquetes(db, e, new Date()), 'paquetesAction');
}
export async function crearPaqueteAction(input: unknown) {
  return conLaWeb(refrescar(await runEquipoAction(async (e) => crearPaquete(db, e, entrada(datosPaqueteSchema, input), new Date()), 'crearPaqueteAction')));
}
export async function cambiarPaqueteAction(input: unknown) {
  return conLaWeb(refrescar(await runEquipoAction(async (e) => cambiarPaquete(db, e, entrada(cambioPaqueteSchema, input), new Date()), 'cambiarPaqueteAction')));
}
/** Dejar de vender (la pregunta de la hoja) o volver a vender (el renglón de «Ya no se venden»). */
export async function ponerALaVentaAction(input: unknown) {
  return conLaWeb(refrescar(await runEquipoAction(async (e) => ponerALaVenta(db, e, entrada(ventaPaqueteSchema, input), new Date()), 'ponerALaVentaAction')));
}
/** «Eliminar» un paquete que nunca se vendió; la web se reconstruye, como al cambiarlo (crítica 1, F5). */
export async function eliminarPaqueteAction(input: unknown) {
  return conLaWeb(refrescar(await runEquipoAction(async (e) => eliminarPaquete(db, e, entrada(eliminarPaqueteSchema, input), new Date()), 'eliminarPaqueteAction')));
}

export async function politicasAction() {
  return runEquipoRead(async (e) => leerPoliticas(db, e, new Date()), 'politicasAction');
}
/**
 * Un número, un interruptor (su «Deshacer» es volver a mandarlo con la marca nueva) o las metas. «Cancela sin perder su
 * clase», al subirla, pide `desde`; mandar lo que vale hoy quita el cambio que venía («Quitar el cambio»). La respuesta
 * trae `aviso` (`cambia` o `yaNoCambia`, y a cuántas) si la hoja ofrece «Avisar a las alumnas»; null si no.
 */
export async function cambiarReglaAction(input: unknown) {
  return refrescar(await runEquipoAction(async (e) => cambiarRegla(db, e, entrada(reglaSchema, input), new Date()), 'cambiarReglaAction'));
}
/** La ventana «¿Desde cuándo vale?»: cuántas reservas y alumnas pierden tiempo, a cuántas se les avisaría y entre qué días. */
export async function vistaPreviaReglaAction(input: unknown) {
  return runEquipoRead(async (e) => vistaPreviaRegla(db, e, entrada(vistaPreviaSchema, input), new Date()), 'vistaPreviaReglaAction');
}
/**
 * «Avisar a las alumnas», después de cambiar la regla: en la campana y como aviso emergente (R23). No cambia nada del panel: no refresca. Se niega
 * con `NADA_QUE_AVISAR` («No hay nada que avisar.») si lo último que se guardó no tiene aviso (la hoja solo ofrece el
 * botón con `aviso`), y da `{ avisadas: 0 }` si ya se avisó.
 */
export async function avisarCambioReglaAction(input: unknown) {
  return runEquipoAction(async (e) => avisarCambioRegla(db, e, entrada(avisoReglaSchema, input), new Date()), 'avisarCambioReglaAction');
}
/** La hoja de «Es un cambio de fondo» de Términos o Privacidad: a cuántas alumnas se les pedirá aceptarlo. */
export async function cuantasAceptaranAction() {
  return runEquipoRead(async (e) => cuantasAceptaran(db, e), 'cuantasAceptaranAction');
}

export async function textosAction() {
  return runEquipoRead(async (e) => leerTextos(db, e), 'textosAction');
}
/**
 * `tipo`: «Solo corregí algo» (`correccion`) o «Es un cambio de fondo» (`fondo`). Uno de fondo de Términos o Privacidad
 * lo aceptan las alumnas al entrar (`avisadas` en 0); el del permiso de salud avisa en la campana y como aviso emergente (R23). Si cambió Términos o
 * Privacidad (de las dos formas), la web se reconstruye; el permiso de salud no sale en ella.
 */
export async function guardarTextoAction(input: unknown) {
  return conLaWeb(
    refrescar(await runEquipoAction(async (e) => guardarTexto(db, e, entrada(textoSchema, input) as Parameters<typeof guardarTexto>[2], new Date()), 'guardarTextoAction')),
    (t) => t.cambio && t.texto.documento !== 'permisoSalud',
  );
}

export async function iconoAction() {
  return runEquipoRead(async (e) => leerIcono(db, e), 'iconoAction');
}
export async function guardarIconoAction(input: unknown) {
  return refrescar(await runEquipoAction(async (e) => guardarIcono(db, e, entrada(iconoSchema, input), new Date()), 'guardarIconoAction'));
}
