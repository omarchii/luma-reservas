import { timeLabel } from '@/lib/booking/time';
import type { ClaseEquipo } from '@/lib/equipo/dia';
import { alumnasConLugar } from '@/lib/panel/clases/cancelar-clase';
import { tomadosDe } from '@/lib/panel/lugares';
import { diaDeLaClase } from '@/lib/panel/reservar';

/*
 * «Cancelar» desde el Inicio (crítica 1, F9; spec §10; `c1bCan`, c1-b.js:322-372): lo que se decide sin pantalla. Los
 * textos son los del dibujo.
 */

export const TITULO_QUE_CLASE = '¿Qué clase?';
export const CARGANDO_CLASES = 'Cargando las clases…';
export const NO_CARGARON = 'No pudimos cargar las clases';
export const REVISA_INTERNET = 'Revisa tu internet y vuelve a intentar.';
export const SIN_CLASES_HOY = 'Hoy ya no quedan clases';
/** Otro día sin clases (un domingo): el dibujo solo trae el de hoy; el usuario eligió este (plan, «Decisiones al juntar», 12). */
export const SIN_CLASES_OTRO_DIA = 'Ese día no hay clases';
export const OTRO_DIA = 'Busca en otro día con la flecha.';
export const CANCELAR_TODA = 'Cancelar toda la clase';

/**
 * Las clases que salen en «¿Qué clase?»: en pie y sin empezar; sin `clases.cancelar` (Recepción), solo las que tienen
 * alumnas: no hay nada más que pueda cancelar (spec §10). La hora puede llegar como texto desde la acción.
 */
export function clasesParaCancelar(clases: readonly ClaseEquipo[], o: { todaLaClase: boolean }, ahora: Date): ClaseEquipo[] {
  return clases.filter((c) => c.status === 'programada' && new Date(c.startsAt).getTime() > ahora.getTime() && (o.todaLaClase || alumnasConLugar(c) > 0));
}

export const sinClasesTitulo = (dia: string, hoy: string) => (dia === hoy ? SIN_CLASES_HOY : SIN_CLASES_OTRO_DIA);

/** «¿A quién le cancelas?» o, sin ninguna reservada, «Nadie ha reservado» (solo queda «Cancelar toda la clase»). */
export const tituloQuien = (conLugar: number) => (conLugar > 0 ? '¿A quién le cancelas?' : 'Nadie ha reservado');

/** Bajo el título del paso 2: «Hoy, 9:00 AM · con Andrea» o «Jueves 10, 9:00 AM · con Andrea». */
export const bajoTituloQuien = (c: Pick<ClaseEquipo, 'localDate' | 'time' | 'coach'>, hoy: string) =>
  `${c.localDate === hoy ? 'Hoy' : diaDeLaClase(c.localDate, hoy)}, ${timeLabel(c.time)} · con ${c.coach.short}`;

/** Lo que oye el lector en cada renglón de «¿Qué clase?»: «Hoy, miércoles 9, 9:00 AM, con Andrea, 4 de 5». */
export const vozDeClase = (c: Pick<ClaseEquipo, 'localDate' | 'time' | 'coach' | 'ocupados' | 'lugares'>, hoy: string) =>
  `${diaDeLaClase(c.localDate, hoy)}, ${timeLabel(c.time)}, con ${c.coach.short}, ${tomadosDe(c)} de ${c.lugares.length}`;
