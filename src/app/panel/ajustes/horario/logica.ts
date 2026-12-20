import type { CoachView } from '@/lib/alumna/horario';
import { MESES } from '@/lib/alumna/fechas';
import { MONTHS, addDays, laHora, timeLabel, weekdayOf } from '@/lib/booking/time';
import { MAX_COACHES_TURNO, type Turno } from '@/lib/booking/turno';
import type { HoraDelTurno, HoraTurno, HorarioEquipo, TurnoHorario, VistaPrevia } from '@/lib/equipo/horario';
import { DIAS_ABREV, DIAS_TITULO } from '@/lib/fechas-es';
import { capitalizar, joinEs } from '@/lib/text';

/*
 * El horario de siempre en la pantalla (spec del panel, sección 9; dibujo: bloque 3, `horario`, p3-linea.js:84-145). Puro:
 * lo usan la vista y las hojas, y se prueba sin navegador. Los tipos de la 2b, solo como tipos (sus archivos leen la base).
 */

/** 0 = lunes … 6 = domingo, como `weekdayOf` y el servidor. */
export const DIAS = DIAS_TITULO;
export const DIAS_CORTOS = DIAS_ABREV;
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

/**
 * Lo elegido en la hoja del turno (F3·2): cada hora con su coach, los renglones que se ven (`filas`: las coaches del turno en
 * el orden de su primera hora, luego las que se agregaron; un renglón no se va al quitarle sus horas) y desde cuándo.
 */
export type Eleccion = { horas: HoraTurno[]; filas: string[]; desde: string };
export type Boton = { texto: string; apagado: boolean };
/** Nada que guardar: al abrir sin tocar nada y tras «Alguien cambió esto…» hasta que se toque algo. */
export const CAMBIA_ALGO: Boton = { texto: 'Cambia algo primero', apagado: true };

export const elTurno = (h: Pick<HorarioEquipo, 'turnos'>, weekday: number, turno: Turno): TurnoHorario =>
  h.turnos.find((t) => t.weekday === weekday && t.turno === turno) ?? { weekday, turno, hoy: [], cambios: [], marca: '' };

/** El domingo está cerrado si no tiene clases hoy ni guardadas para después (F3·1: siempre sale, cerrado por omisión). */
export const domingoCerrado = (h: Pick<HorarioEquipo, 'turnos'>) =>
  !h.turnos.some((t) => t.weekday === 6 && (t.hoy.length > 0 || t.cambios.some((c) => c.horas.length > 0)));

const enOrden = (hs: readonly HoraTurno[]) => [...hs].sort((a, b) => a.hora.localeCompare(b.hora));
/** Las horas de una versión como las elige la hoja. */
export const aHoras = (hs: readonly HoraDelTurno[]): HoraTurno[] => enOrden(hs.map((h) => ({ hora: h.time, coachId: h.coachId })));

/** Cada coach con sus horas, en el orden de su primera hora (`c1bQuien`, c1-b.js:126). */
export function quienes(hs: readonly HoraTurno[]): { coachId: string; horas: string[] }[] {
  const out: { coachId: string; horas: string[] }[] = [];
  for (const h of enOrden(hs)) {
    const g = out.find((x) => x.coachId === h.coachId);
    if (g) g.horas.push(h.hora);
    else out.push({ coachId: h.coachId, horas: [h.hora] });
  }
  return out;
}
/** Lo mismo con las horas de un turno guardado: la tarjeta y el bloque de la semana. */
export const gruposDelTurno = (hs: readonly HoraDelTurno[]) => quienes(aHoras(hs));

export const horasDe = (hs: readonly HoraDelTurno[]) => hs.map((h) => h.time).sort();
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

/** Lo que vale en `desde`: el último cambio guardado que empieza ese día o antes; si no hay, el de hoy. */
export function baseEn(t: TurnoHorario, desde: string): readonly HoraDelTurno[] {
  return t.cambios.filter((c) => c.desde <= desde).at(-1)?.horas ?? t.hoy;
}

/** Los cambios guardados que empiezan después de `desde`: guardar desde `desde` los quita (`guardarHorario` borra esas versiones). */
export const cambiosQueSeQuitan = (t: TurnoHorario, desde: string) => t.cambios.filter((c) => c.desde > desde);

/** Lo que la hoja trae elegido al abrir, o tras un choque: lo que vale en esa fecha (sin las horas de quien ya no está en el equipo). */
export function eleccionEn(t: TurnoHorario, desde: string, coaches: readonly CoachView[]): Eleccion {
  const horas = aHoras(baseEn(t, desde)).filter((h) => coaches.some((c) => c.id === h.coachId));
  return { horas, filas: quienes(horas).map((q) => q.coachId), desde };
}

const claveDe = (hs: readonly HoraTurno[]) => enOrden(hs).map((h) => `${h.hora}|${h.coachId}`).join();
const mismasHoras = (a: readonly HoraTurno[], b: readonly HoraTurno[]) => claveDe(a) === claveDe(b);

/** Otra fecha en «Desde cuándo»: sin tocar nada, lo que vale en esa fecha; si ya se tocó algo, lo elegido se queda. */
export function conFecha(t: TurnoHorario, e: Eleccion, desde: string, coaches: readonly CoachView[]): Eleccion {
  return mismasHoras(e.horas, eleccionEn(t, e.desde, coaches).horas) ? eleccionEn(t, desde, coaches) : { ...e, desde };
}

/** Los renglones de la hoja: los de `filas` y, por si acaso, cualquier coach con horas que no esté ahí. */
export const filasDe = (e: Eleccion) => [...new Set([...e.filas, ...quienes(e.horas).map((q) => q.coachId)])];
/** Con cuatro renglones ya no sale «Agregar» (`lleno`, c1-b.js). */
export const estaLleno = (e: Eleccion) => filasDe(e).length >= MAX_COACHES_TURNO;
export const quienDa = (e: Eleccion, hora: string) => e.horas.find((h) => h.hora === hora)?.coachId ?? null;

/** Tocar una hora en el renglón de una coach: si ya es suya, se suelta; si está libre o la da otra, pasa a ella. */
export function tocarHora(e: Eleccion, hora: string, coachId: string): Eleccion {
  const otras = e.horas.filter((h) => h.hora !== hora);
  return { ...e, horas: quienDa(e, hora) === coachId ? otras : enOrden([...otras, { hora, coachId }]) };
}
/** «Agregar a Cami»: su renglón, vacío, al final. */
export const agregarFila = (e: Eleccion, coachId: string): Eleccion => (filasDe(e).includes(coachId) ? e : { ...e, filas: [...filasDe(e), coachId] });

/** Lo que dice el lector de una hora en el renglón de una coach: «8:00, Cami», «8:00, la da José» o «8:00, libre». */
export function etiquetaDeLaHora(e: Eleccion, hora: string, coachId: string, coaches: readonly CoachView[]): string {
  const quien = quienDa(e, hora);
  if (quien === coachId) return `${etiquetaHora(hora)}, ${nombreDeCoach(coaches, coachId)}`;
  if (quien) return `${etiquetaHora(hora)}, la da ${nombreDeCoach(coaches, quien)}`;
  return `${etiquetaHora(hora)}, libre`;
}

/** Las horas de la hoja: las del dibujo y las ya elegidas, en orden. */
export const opcionesDeHora = (turno: Turno, elegidas: readonly string[]) => [...new Set([...HORAS_DEL_TURNO[turno], ...elegidas])].sort();

/** ¿Guardar cambiaría algo? La regla de «Así ya está el horario desde esa fecha.» de `guardarHorario` (2b). */
export function hayCambio(t: TurnoHorario, e: Eleccion): boolean {
  if (cambiosQueSeQuitan(t, e.desde).length > 0) return true;
  return !mismasHoras(aHoras(baseEn(t, e.desde)), e.horas);
}

/** El turno no tiene clases en esa fecha ni se le ponen: guardar solo quita los cambios que ya tenía para después. */
const soloQuitaCambios = (t: TurnoHorario, e: Eleccion) => e.horas.length === 0 && baseEn(t, e.desde).length === 0 && cambiosQueSeQuitan(t, e.desde).length > 0;

/** El botón principal de la hoja (c1-b.js:198). */
export function botonDelTurno(t: TurnoHorario, e: Eleccion, hoy: string): Boton {
  const fecha = enFrase(e.desde, hoy);
  if (soloQuitaCambios(t, e)) {
    const quitan = cambiosQueSeQuitan(t, e.desde);
    return { texto: quitan.length === 1 ? `Quitar el cambio del ${enFrase(quitan[0].desde, hoy)}` : 'Quitar los cambios guardados', apagado: false };
  }
  if (!hayCambio(t, e)) return CAMBIA_ALGO;
  if (e.horas.length === 0) return { texto: `Quitar este turno desde el ${fecha}`, apagado: false };
  return { texto: `Guardar desde el ${fecha}`, apagado: false };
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
  if (dias.length === 1) out.push({ tipo: 'yaLoVen', texto: `${capitalizar(conLos(dias, hoy))} ya lo ven las alumnas: se queda igual. Cámbialo desde Clases.` });
  if (dias.length > 1) out.push({ tipo: 'yaLoVen', texto: `${capitalizar(conLos(dias, hoy))} ya los ven las alumnas: se quedan igual. Cámbialos desde Clases.` });
  const cs = previa.seQuedan.slice(0, 3).map((c) => `del ${enFrase(c.fecha, hoy)} a ${laHora(c.time)}`);
  const mas = previa.seQuedan.length - cs.length;
  const lista = mas > 0 ? `${cs.join(', ')} y ${mas} más` : joinEs(cs);
  if (previa.seQuedan.length === 1) out.push({ tipo: 'yaTieneAlumnas', texto: `La ${lista} ya tiene alumnas: se queda igual. Cámbiala desde Clases.` });
  if (previa.seQuedan.length > 1) out.push({ tipo: 'yaTieneAlumnas', texto: `Las ${lista} ya tienen alumnas: se quedan igual. Cámbialas desde Clases.` });
  const cerrados = previa.cerrados;
  if (cerrados.length === 1) out.push({ tipo: 'estaCerrado', texto: `${capitalizar(conLos(cerrados, hoy))} está cerrado: sigue cerrado y, si se vuelve a abrir, trae este horario.` });
  if (cerrados.length > 1) out.push({ tipo: 'estaCerrado', texto: `${capitalizar(conLos(cerrados, hoy))} están cerrados: siguen cerrados y, si se vuelven a abrir, traen este horario.` });
  return out;
}

/** Con varias a la vez, en celular gana la que más pesa (bloque 10, ELECCIONES-P10 «Hoja por hoja»; `turno.pro`, def/ajustes.cjs). */
const PESO_EN_CELULAR: readonly Consecuencia['tipo'][] = ['yaTieneAlumnas', 'yaLoVen', 'estaCerrado', 'seQuitaElCambio'];

/**
 * El renglón de la hoja del turno en celular (un renglón de apoyo como máximo, D-64 y D-66): la consecuencia que más pesa,
 * o `null` si guardar no trae ninguna (entonces no va ninguno).
 */
export function apoyoDelTurnoEnCelular(t: TurnoHorario, e: Eleccion, previa: PreviaDelTurno | null, hoy: string): string | null {
  const todas = consecuenciasDelTurno(t, e, previa, hoy);
  for (const tipo of PESO_EN_CELULAR) {
    const c = todas.find((x) => x.tipo === tipo);
    if (c) return c.texto;
  }
  return null;
}

/** El «Listo» al guardar un turno (c1-b.js:203): «Listo. El miércoles en la mañana cambia desde el 16.» De otro mes, «el 4 ene». */
export function textoListo(t: TurnoHorario, e: Eleccion, hoy: string): string {
  const dia = DIAS[t.weekday].toLowerCase();
  if (t.hoy.length === 0 && soloQuitaCambios(t, e)) return `Listo. El ${dia} sigue sin clases ${EN_EL_TURNO[t.turno]}.`;
  return `Listo. El ${dia} ${EN_EL_TURNO[t.turno]} cambia desde el ${fechaCorta(e.desde, hoy).replace(/^\S+ /, '')}.`;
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
