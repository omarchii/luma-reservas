import type { CoachView } from '@/lib/alumna/horario';
import { MESES } from '@/lib/alumna/fechas';
import { MONTHS, addDays, laHora, timeLabel, weekdayOf } from '@/lib/booking/time';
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
/** Nada que guardar: al abrir sin tocar nada y tras «Alguien cambió esto…» hasta que se toque algo. */
export const CAMBIA_ALGO: Boton = { texto: 'Cambia algo primero', apagado: true };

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
const otroMes = (fecha: string, hoy: string) => fecha.slice(0, 7) !== hoy.slice(0, 7);
const elMes = (fecha: string) => Number(fecha.slice(5, 7)) - 1;
/**
 * «Lun 21» (las fechas de «Desde cuándo», p3-linea.js:127). Con el mes si no es el de `hoy` («Lun 4 ene»): con hasta 60
 * días, «lun 8» se leería como otra fecha. Con el año solo si es el mismo mes de otro año («Lun 6 dic 2027»).
 */
export function fechaCorta(fecha: string, hoy: string): string {
  const dia = `${DIAS_CORTOS[weekdayOf(fecha)]} ${Number(fecha.slice(8))}`;
  if (!otroMes(fecha, hoy)) return dia;
  return `${dia} ${MONTHS[elMes(fecha)]}${elMes(fecha) === elMes(hoy) ? ` ${fecha.slice(0, 4)}` : ''}`;
}
/** Lo mismo, dentro de una frase: «lun 21». */
const enFrase = (fecha: string, hoy: string) => fechaCorta(fecha, hoy).toLowerCase();
const conLos = (fechas: readonly string[], hoy: string) => joinEs(fechas.map((f) => `el ${enFrase(f, hoy)}`));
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

/** El turno no tiene clases en esa fecha ni se le ponen: guardar solo quita los cambios que ya tenía para después. */
const soloQuitaCambios = (t: TurnoHorario, e: Eleccion) => e.horas.length === 0 && baseEn(t, e.desde).length === 0 && cambiosQueSeQuitan(t, e.desde).length > 0;

/** El botón principal de la hoja (`horHoja`, p3-linea.js:123). */
export function botonDelTurno(t: TurnoHorario, e: Eleccion, hoy: string): Boton {
  const fecha = enFrase(e.desde, hoy);
  if (soloQuitaCambios(t, e)) {
    const quitan = cambiosQueSeQuitan(t, e.desde);
    return { texto: quitan.length === 1 ? `Quitar el cambio del ${enFrase(quitan[0].desde, hoy)}` : 'Quitar los cambios guardados', apagado: false };
  }
  if (!e.coachId && (e.horas.length > 0 || baseEn(t, e.desde).length === 0)) return { texto: 'Elige quién da la clase', apagado: true };
  if (!hayCambio(t, e)) return CAMBIA_ALGO;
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
export const cambioGuardado = (t: TurnoHorario, hoy: string): string | null => (t.cambios[0] ? `Cambia el ${enFrase(t.cambios[0].desde, hoy)}` : null);

/**
 * Los renglones de apoyo de la hoja del turno (D-54; duda 6): el cambio guardado que se quita; qué días y qué clases se
 * quedan como están, con fecha y hora, y que se cambian desde Clases; los días cerrados. Sin número de alumnas ni aviso.
 * Si guardar solo quita un cambio, ya lo dice el botón; si quita varios, las fechas van aquí.
 */
export function apoyoDelTurno(t: TurnoHorario, e: Eleccion, previa: PreviaDelTurno | null, hoy: string): string[] {
  return consecuenciasDelTurno(t, e, previa, hoy).map((c) => c.texto);
}

type PreviaDelTurno = Pick<VistaPrevia, 'seQuedan' | 'diasQueSeQuedan' | 'cerrados'>;
type Consecuencia = { tipo: 'seQuitaElCambio' | 'yaLoVen' | 'yaTieneAlumnas' | 'estaCerrado'; texto: string };

/** Lo que trae guardar, en el orden de la hoja en tableta y computadora (el de hoy). */
function consecuenciasDelTurno(t: TurnoHorario, e: Eleccion, previa: PreviaDelTurno | null, hoy: string): Consecuencia[] {
  const out: Consecuencia[] = [];
  const quitan = cambiosQueSeQuitan(t, e.desde).map((c) => c.desde);
  if (quitan.length === 1 && !soloQuitaCambios(t, e)) out.push({ tipo: 'seQuitaElCambio', texto: `También se quita el cambio que ya tenías para ${conLos(quitan, hoy)}.` });
  if (quitan.length > 1) out.push({ tipo: 'seQuitaElCambio', texto: `También se quitan los cambios que ya tenías para ${conLos(quitan, hoy)}.` });
  if (!previa) return out;
  const dias = previa.diasQueSeQuedan;
  if (dias.length === 1) out.push({ tipo: 'yaLoVen', texto: `${mayuscula(conLos(dias, hoy))} ya lo ven las alumnas: se queda igual. Cámbialo desde Clases.` });
  if (dias.length > 1) out.push({ tipo: 'yaLoVen', texto: `${mayuscula(conLos(dias, hoy))} ya los ven las alumnas: se quedan igual. Cámbialos desde Clases.` });
  const cs = previa.seQuedan.slice(0, 3).map((c) => `del ${enFrase(c.fecha, hoy)} a ${laHora(c.time)}`);
  const mas = previa.seQuedan.length - cs.length;
  const lista = mas > 0 ? `${cs.join(', ')} y ${mas} más` : joinEs(cs);
  if (previa.seQuedan.length === 1) out.push({ tipo: 'yaTieneAlumnas', texto: `La ${lista} ya tiene alumnas: se queda igual. Cámbiala desde Clases.` });
  if (previa.seQuedan.length > 1) out.push({ tipo: 'yaTieneAlumnas', texto: `Las ${lista} ya tienen alumnas: se quedan igual. Cámbialas desde Clases.` });
  const cerrados = previa.cerrados;
  if (cerrados.length === 1) out.push({ tipo: 'estaCerrado', texto: `${mayuscula(conLos(cerrados, hoy))} está cerrado: sigue cerrado y, si se vuelve a abrir, trae este horario.` });
  if (cerrados.length > 1) out.push({ tipo: 'estaCerrado', texto: `${mayuscula(conLos(cerrados, hoy))} están cerrados: siguen cerrados y, si se vuelven a abrir, traen este horario.` });
  return out;
}

/** Con varias a la vez, en celular gana la que más pesa (bloque 10, ELECCIONES-P10 «Hoja por hoja»; `turno.pro`, def/ajustes.cjs). */
const PESO_EN_CELULAR: readonly Consecuencia['tipo'][] = ['yaTieneAlumnas', 'yaLoVen', 'estaCerrado', 'seQuitaElCambio'];

/**
 * El renglón de la hoja del turno en celular (un renglón de apoyo como máximo, D-64 y D-66): la consecuencia que más pesa,
 * o `null` si guardar no trae ninguna (entonces va «Hoy: José · …» bajo el título).
 */
export function apoyoDelTurnoEnCelular(t: TurnoHorario, e: Eleccion, previa: PreviaDelTurno | null, hoy: string): string | null {
  const todas = consecuenciasDelTurno(t, e, previa, hoy);
  for (const tipo of PESO_EN_CELULAR) {
    const c = todas.find((x) => x.tipo === tipo);
    if (c) return c.texto;
  }
  return null;
}

/** El «Listo» al guardar un turno (p3-linea.js:139). */
export function textoListo(t: TurnoHorario, e: Eleccion, coaches: readonly CoachView[], hoy: string): string {
  const fecha = enFrase(e.desde, hoy);
  const dia = DIAS[t.weekday].toLowerCase();
  if (t.hoy.length === 0 && soloQuitaCambios(t, e)) return `Listo. El ${dia} sigue sin clases ${EN_EL_TURNO[t.turno]}.`;
  const quien = nombreDeCoach(coaches, e.coachId);
  return e.horas.length > 0 && quien
    ? `Listo. Desde el ${fecha}, ${quien} da el ${dia} ${EN_EL_TURNO[t.turno]}.`
    : `Listo. Desde el ${fecha}, el ${dia} ya no tiene clases ${EN_EL_TURNO[t.turno]}.`;
}

export const diasTexto = (n: number) => (n === 1 ? '1 día' : `${n} días`);
/** Hasta qué día reservan con `n` días (`hasta` es hoy + valor; se corre). */
export const hastaCon = (abre: HorarioEquipo['abreDias'], n: number) => addDays(abre.hasta, n - abre.valor);
/** «martes 15»; de otro mes, «lunes 8 de febrero» (a lo más faltan 60 días: nunca hace falta el año). */
const diaLargo = (fecha: string, hoy: string) =>
  `${DIAS[weekdayOf(fecha)].toLowerCase()} ${Number(fecha.slice(8))}${otroMes(fecha, hoy) ? ` de ${MESES[elMes(fecha)]}` : ''}`;

/** Los renglones de «¿Cuántos días ven las alumnas?» (`NDIAS.pie`, p3-linea.js:132; duda nueva: al bajar los días). Al bajar, solo que no se cierra nada: «reservan hasta el martes 15» lo contradiría. */
export function apoyoDeDias(abre: HorarioEquipo['abreDias'], n: number, hoy: string): string[] {
  if (n < abre.valor) return ['Los días que ya ven se quedan abiertos.'];
  const hasta = diaLargo(hastaCon(abre, n), hoy);
  if (n === abre.valor) return [`Hoy pueden reservar hasta el ${hasta}.`];
  return [`Con ${diasTexto(n)}, reservan hasta el ${hasta}.`];
}

/** El botón de la hoja de los días (`numHoja`, p3-linea.js:64). */
export function botonDeDias(abre: HorarioEquipo['abreDias'], n: number): Boton {
  return n === abre.valor ? { texto: 'Cambia el número primero', apagado: true } : { texto: `Dejarlo en ${diasTexto(n)}`, apagado: false };
}
export const textoListoDias = (n: number) => `Listo. Las alumnas ya ven ${diasTexto(n)}.`;
