import type { CoachView } from '@/lib/alumna/horario';
import { addDays, dayLabelShort, laHora, timeLabel, weekdayOf } from '@/lib/booking/time';
import type { Turno } from '@/lib/booking/turno';
import type { HoraDelTurno, HorarioEquipo, TurnoHorario, VistaPrevia } from '@/lib/equipo/horario';
import { joinEs } from '@/lib/text';

/*
 * El horario de siempre en la pantalla (spec del panel, sección 9; dibujo: bloque 3, `horario`, p3-linea.js:84-145). Puro:
 * lo usan la vista y las hojas, y se prueba sin navegador. Los tipos de la 2b, solo como tipos (sus archivos leen la base).
 */

/** 0 = lunes … 6 = domingo, como `weekdayOf` y el servidor. */
export const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'] as const;
export const DIAS_CORTOS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'] as const;
export const NOMBRE_TURNO: Record<Turno, string> = { manana: 'Mañana', tarde: 'Tarde' };
export const EN_EL_TURNO: Record<Turno, string> = { manana: 'en la mañana', tarde: 'en la tarde' };
/** Las horas que ofrece la hoja (`HP`, p3-linea.js:85); las que ya tiene el turno y no están aquí se suman. */
export const HORAS_DEL_TURNO: Record<Turno, readonly string[]> = {
  manana: ['07:00', '08:00', '09:00', '10:00', '11:00'],
  tarde: ['17:00', '18:00', '19:00', '20:00', '21:00'],
};
/** Lo que acepta `guardarAbreDias` (2b). */
export const ABRE_DIAS_MIN = 1;
export const ABRE_DIAS_MAX = 60;

export type Eleccion = { coachId: string | null; horas: string[]; desde: string };
export type Boton = { texto: string; apagado: boolean };

export const elTurno = (h: Pick<HorarioEquipo, 'turnos'>, weekday: number, turno: Turno): TurnoHorario =>
  h.turnos.find((t) => t.weekday === weekday && t.turno === turno) ?? { weekday, turno, hoy: [], cambios: [], marca: '' };

/** Lunes a sábado, como el dibujo; el domingo solo si tiene clases hoy o guardadas para después (duda nueva: el domingo). */
export function diasVisibles(h: Pick<HorarioEquipo, 'turnos'>): number[] {
  const domingo = h.turnos.some((t) => t.weekday === 6 && (t.hoy.length > 0 || t.cambios.some((c) => c.horas.length > 0)));
  return domingo ? [0, 1, 2, 3, 4, 5, 6] : [0, 1, 2, 3, 4, 5];
}

export const horasDe = (hs: readonly HoraDelTurno[]) => hs.map((h) => h.time).sort();
/** La coach del turno: la de su primera hora (cada turno lo da una sola persona, p3-linea-conf.js:29). */
export const coachDe = (hs: readonly HoraDelTurno[]) => hs[0]?.coachId ?? null;
export const nombreDeCoach = (coaches: readonly CoachView[], id: string | null) => coaches.find((c) => c.id === id)?.short ?? null;
export const clasesTexto = (n: number) => (n === 1 ? '1 clase' : `${n} clases`);
export const clasesDelDia = (h: Pick<HorarioEquipo, 'turnos'>, weekday: number) =>
  elTurno(h, weekday, 'manana').hoy.length + elTurno(h, weekday, 'tarde').hoy.length;

const sinMeridiano = (time: string) => timeLabel(time).replace(/ (AM|PM)$/, '');
const meridiano = (time: string) => (time < '12:00' ? 'AM' : 'PM');
const mismoMeridiano = (horas: readonly string[]) => horas.every((h) => meridiano(h) === meridiano(horas[0]));

/** «8:00, 9:00 y 10:00 AM» (`hsTxt`, p3-linea.js:88): la tarjeta del celular y la hoja. Mezcladas, cada una con lo suyo. */
export function horasLargas(horas: readonly string[]): string {
  if (horas.length === 0) return '';
  return mismoMeridiano(horas) ? `${joinEs(horas.map(sinMeridiano))} ${meridiano(horas[0])}` : joinEs(horas.map(timeLabel));
}

/** «8, 9 y 10 AM» (`hsCorto`, p3-linea.js:89): el bloque de computadora. Con minutos, «8:30». */
export function horasCortas(horas: readonly string[]): string {
  if (horas.length === 0) return '';
  const corta = (h: string) => sinMeridiano(h).replace(/:00$/, '');
  return mismoMeridiano(horas) ? `${joinEs(horas.map(corta))} ${meridiano(horas[0])}` : joinEs(horas.map((h) => `${corta(h)} ${meridiano(h)}`));
}

/** «6:00» en la pastilla de una hora: la hoja ya dice el turno. */
export const etiquetaHora = sinMeridiano;
/** «Lun 21» (las fechas de «Desde cuándo», p3-linea.js:127). */
export const fechaCorta = (fecha: string) => `${DIAS_CORTOS[weekdayOf(fecha)]} ${Number(fecha.slice(8))}`;
/** «lun 21 dic», dentro de una frase. */
const fechaMedia = (fecha: string) => dayLabelShort(fecha).toLowerCase();
const conLos = (fechas: readonly string[]) => joinEs(fechas.map((f) => `el ${fechaMedia(f)}`));
const mayuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Lo que vale en `desde`: el último cambio guardado que empieza ese día o antes; si no hay, el de hoy. */
export function baseEn(t: TurnoHorario, desde: string): readonly HoraDelTurno[] {
  return t.cambios.filter((c) => c.desde <= desde).at(-1)?.horas ?? t.hoy;
}

/** Los cambios guardados que empiezan después de `desde`: guardar desde `desde` los quita (`guardarHorario` borra esas versiones). */
export const cambiosQueSeQuitan = (t: TurnoHorario, desde: string) => t.cambios.filter((c) => c.desde > desde);

/** Lo que la hoja trae elegido al abrir, o tras un choque: lo que vale en esa fecha (sin coach si ya no está en el equipo). */
export function eleccionEn(t: TurnoHorario, desde: string, coaches: readonly CoachView[]): Eleccion {
  const base = baseEn(t, desde);
  const coachId = coachDe(base);
  return { coachId: coaches.some((c) => c.id === coachId) ? coachId : null, horas: horasDe(base), desde };
}

const mismaEleccion = (a: Eleccion, b: Eleccion) => a.coachId === b.coachId && a.horas.join() === b.horas.join();

/** Otra fecha en «Desde cuándo»: sin tocar nada, lo que vale en esa fecha; si ya se tocó algo, lo elegido se queda. */
export function conFecha(t: TurnoHorario, e: Eleccion, desde: string, coaches: readonly CoachView[]): Eleccion {
  return mismaEleccion(e, eleccionEn(t, e.desde, coaches)) ? eleccionEn(t, desde, coaches) : { ...e, desde };
}

/** Las horas de la hoja: las del dibujo y las ya elegidas, en orden. */
export const opcionesDeHora = (turno: Turno, elegidas: readonly string[]) => [...new Set([...HORAS_DEL_TURNO[turno], ...elegidas])].sort();
export const alternarHora = (horas: readonly string[], h: string) => (horas.includes(h) ? horas.filter((x) => x !== h) : [...horas, h].sort());

/** ¿Guardar cambiaría algo? La regla de «Así ya está el horario desde esa fecha.» de `guardarHorario` (2b). */
export function hayCambio(t: TurnoHorario, e: Eleccion): boolean {
  if (cambiosQueSeQuitan(t, e.desde).length > 0) return true;
  const base = baseEn(t, e.desde);
  if (e.horas.length === 0) return base.length > 0;
  return horasDe(base).join() !== [...e.horas].sort().join() || !base.every((h) => h.coachId === e.coachId);
}

/** El botón principal de la hoja (`horHoja`, p3-linea.js:123). */
export function botonDelTurno(t: TurnoHorario, e: Eleccion): Boton {
  const fecha = fechaCorta(e.desde).toLowerCase();
  if (!e.coachId && (e.horas.length > 0 || baseEn(t, e.desde).length === 0)) return { texto: 'Elige quién da la clase', apagado: true };
  if (!hayCambio(t, e)) return { texto: 'Cambia algo primero', apagado: true };
  if (e.horas.length === 0) return { texto: `Quitar este turno desde el ${fecha}`, apagado: false };
  return { texto: `Guardar desde el ${fecha}`, apagado: false };
}

/** Bajo el título de la hoja: lo de hoy (`horHoja`, p3-linea.js:130). */
export function hoyDelTurno(t: TurnoHorario, coaches: readonly CoachView[]): string {
  if (t.hoy.length === 0) return 'Hoy no hay clases en este turno.';
  const quien = nombreDeCoach(coaches, coachDe(t.hoy));
  return `Hoy: ${quien ? `${quien} · ` : ''}${horasLargas(horasDe(t.hoy))}`;
}

/** La línea de la tarjeta con un cambio guardado para después (duda nueva: cambios guardados para después). */
export const cambioGuardado = (t: TurnoHorario): string | null => (t.cambios[0] ? `Cambia el ${fechaCorta(t.cambios[0].desde).toLowerCase()}` : null);

/**
 * Los renglones de apoyo de la hoja del turno (D-54; duda 6): el cambio guardado que se quita; qué días y qué clases se
 * quedan como están, con fecha y hora, y que se cambian desde Clases; los días cerrados. Sin número de alumnas ni aviso.
 */
export function apoyoDelTurno(t: TurnoHorario, desde: string, previa: Pick<VistaPrevia, 'seQuedan' | 'diasQueSeQuedan' | 'cerrados'> | null): string[] {
  const out: string[] = [];
  const quitan = cambiosQueSeQuitan(t, desde).map((c) => c.desde);
  if (quitan.length === 1) out.push(`También se quita el cambio que ya tenías para ${conLos(quitan)}.`);
  if (quitan.length > 1) out.push(`También se quitan los cambios que ya tenías para ${conLos(quitan)}.`);
  if (!previa) return out;
  const dias = previa.diasQueSeQuedan;
  if (dias.length === 1) out.push(`${mayuscula(conLos(dias))} ya lo ven las alumnas: se queda como está; cámbialo desde Clases.`);
  if (dias.length > 1) out.push(`${mayuscula(conLos(dias))} ya los ven las alumnas: se quedan como están; cámbialos desde Clases.`);
  const cs = previa.seQuedan.slice(0, 3).map((c) => `del ${fechaMedia(c.fecha)} a ${laHora(c.time)}`);
  const mas = previa.seQuedan.length - cs.length;
  const lista = mas > 0 ? `${cs.join(', ')} y ${mas} más` : joinEs(cs);
  if (previa.seQuedan.length === 1) out.push(`La clase ${lista} ya tiene alumnas: se queda como está; cámbiala desde Clases.`);
  if (previa.seQuedan.length > 1) out.push(`Las clases ${lista} ya tienen alumnas: se quedan como están; cámbialas desde Clases.`);
  const cerrados = previa.cerrados;
  if (cerrados.length === 1) out.push(`${mayuscula(conLos(cerrados))} está cerrado: sigue cerrado y, si se vuelve a abrir, trae este horario.`);
  if (cerrados.length > 1) out.push(`${mayuscula(conLos(cerrados))} están cerrados: siguen cerrados y, si se vuelven a abrir, traen este horario.`);
  return out;
}

/** El «Listo» al guardar un turno (p3-linea.js:139). */
export function textoListo(t: Pick<TurnoHorario, 'weekday' | 'turno'>, e: Eleccion, coaches: readonly CoachView[]): string {
  const fecha = fechaCorta(e.desde).toLowerCase();
  const dia = DIAS[t.weekday].toLowerCase();
  const quien = nombreDeCoach(coaches, e.coachId);
  return e.horas.length > 0 && quien
    ? `Listo. Desde el ${fecha}, ${quien} da el ${dia} ${EN_EL_TURNO[t.turno]}.`
    : `Listo. Desde el ${fecha}, el ${dia} ya no tiene clases ${EN_EL_TURNO[t.turno]}.`;
}

export const diasTexto = (n: number) => (n === 1 ? '1 día' : `${n} días`);
/** Hasta qué día reservan con `n` días (`hasta` es hoy + valor; se corre). */
export const hastaCon = (abre: HorarioEquipo['abreDias'], n: number) => addDays(abre.hasta, n - abre.valor);
const diaYNumero = (fecha: string) => `${DIAS[weekdayOf(fecha)].toLowerCase()} ${Number(fecha.slice(8))}`;

/** Los renglones de «¿Cuántos días ven las alumnas?» (`NDIAS.pie`, p3-linea.js:132; duda nueva: al bajar los días). */
export function apoyoDeDias(abre: HorarioEquipo['abreDias'], n: number): string[] {
  const hasta = diaYNumero(hastaCon(abre, n));
  if (n === abre.valor) return [`Hoy pueden reservar hasta el ${hasta}.`];
  return [`Con ${diasTexto(n)}, reservan hasta el ${hasta}.`, ...(n < abre.valor ? ['Los días que ya ven se quedan abiertos.'] : [])];
}

/** El botón de la hoja de los días (`numHoja`, p3-linea.js:64). */
export function botonDeDias(abre: HorarioEquipo['abreDias'], n: number): Boton {
  return n === abre.valor ? { texto: 'Cambia el número primero', apagado: true } : { texto: `Dejarlo en ${diasTexto(n)}`, apagado: false };
}
export const textoListoDias = (n: number) => `Listo. Las alumnas ya ven ${diasTexto(n)}.`;
