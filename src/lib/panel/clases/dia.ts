import { addDays, weekdayOf } from '@/lib/booking/time';
import { turnoDe, type Turno } from '@/lib/booking/turno';
import type { ClaseEquipo } from '@/lib/equipo/dia';
import { llegaron } from '@/lib/panel/lugares';
import { hayLugarLibre, textoLugares } from '@/lib/panel/reservar';
import type { PermissionKey } from '@/lib/permissions/catalog';
import type { VentanaDeDias } from './ventana';

const DIAS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'] as const;
/** Lo que dicen los botones de los días (`.d-dias em`). */
export const DIAS_CORTOS = ['LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB', 'DOM'] as const;
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'] as const;
const mayuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const numero = (fecha: string) => Number(fecha.slice(8, 10));
const mes = (fecha: string) => MESES[Number(fecha.slice(5, 7)) - 1];

export const puedeVerClases = (p: ReadonlySet<PermissionKey>) => p.has('clases.ver_todas') || p.has('clases.ver_propias');
/** Agregar clases, abrir días y volver a abrir lo cerrado: los dos permisos, como el servidor (`puedeAbrir`, src/lib/equipo/acceso.ts). */
export const puedeAbrirClases = (p: ReadonlySet<PermissionKey>) => p.has('clases.abrir') && p.has('clases.ver_todas');
/** Cómo se llama la parte: quien no ve todas las clases tiene «Mis clases» (como en el menú, `partesDe`). */
export const tituloDeClases = (p: ReadonlySet<PermissionKey>) => (p.has('clases.ver_todas') ? 'Clases' : 'Mis clases');

/** «martes». */
export const nombreDelDia = (fecha: string) => DIAS[weekdayOf(fecha)];
/** «jueves 17»: para «¿Abrir ya el jueves 17?», «Se abre el jueves 17». */
export const elDia = (fecha: string) => `${DIAS[weekdayOf(fecha)]} ${numero(fecha)}`;
/** «Diciembre 2026»: el mes de arriba en celular. */
export const mesDe = (fecha: string) => `${mayuscula(mes(fecha))} ${fecha.slice(0, 4)}`;
/** «7 – 13 de diciembre» (de lunes a domingo), o «30 de noviembre – 6 de diciembre». */
export function rangoDeSemana(lunes: string): string {
  const dom = addDays(lunes, 6);
  return mes(lunes) === mes(dom) ? `${numero(lunes)} – ${numero(dom)} de ${mes(dom)}` : `${numero(lunes)} de ${mes(lunes)} – ${numero(dom)} de ${mes(dom)}`;
}
/** «a», «a y b», «a, b y c». */
export const juntar = (xs: readonly string[]) => (xs.length < 2 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`);

/** «Martes 8 AM»: el último paso de «dónde estás» (spec 4). */
export function nombreDeClase(c: Pick<ClaseEquipo, 'localDate' | 'time'>): string {
  const [h, m] = c.time.split(':').map(Number);
  return `${mayuscula(DIAS[weekdayOf(c.localDate)])} ${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'AM' : 'PM'}`;
}

export type EstadoDelDia = 'pasado' | 'hoy' | 'abierto' | 'sinAbrir';
/** Ya pasó, es hoy, las alumnas ya lo ven o todavía no (de hoy a `vistaHasta`, más los abiertos antes). */
export function estadoDelDia(fecha: string, v: Pick<VentanaDeDias, 'hoy' | 'vistaHasta' | 'abiertosAntes'>): EstadoDelDia {
  if (fecha < v.hoy) return 'pasado';
  if (fecha === v.hoy) return 'hoy';
  return fecha <= v.vistaHasta || v.abiertosAntes.includes(fecha) ? 'abierto' : 'sinAbrir';
}

/**
 * Si un día que aún no ven se puede abrir ya: solo hasta lo armado. El servidor (`abrirDia`, `abrirSemana` en
 * src/lib/booking/abrir-dias.ts) rechaza o salta los días después de `armadoHasta`. Lo usan el «Abrir ya» del día (B3), la
 * hoja (B4) y la semana (B6: `porAbrir` y el «Abrir ya» de cada día; `semana.ts` lo importa de `./dia`).
 */
export const sePuedeAbrir = (fecha: string, v: Pick<VentanaDeDias, 'armadoHasta'>) => fecha <= v.armadoHasta;

/** Más lejos que esto de la ventana, la tira ya no llega seguida hasta el día pedido. */
const HASTA_LEJOS = 62;

/**
 * Los días que recorre la tira de celular: de `desde` a `armadoHasta`. Si la dirección pide uno de fuera, llega hasta él; si
 * está muy lejos (la dirección acepta cualquier fecha), solo su semana: siete días antes y siete después.
 */
export function diasDeLaTira(v: Pick<VentanaDeDias, 'desde' | 'armadoHasta'>, dia: string): string[] {
  const lejos = dia < addDays(v.desde, -HASTA_LEJOS) || dia > addDays(v.armadoHasta, HASTA_LEJOS);
  const desde = lejos ? addDays(dia, -7) : dia < v.desde ? dia : v.desde;
  const hasta = lejos ? addDays(dia, 7) : dia > v.armadoHasta ? dia : v.armadoHasta;
  const out: string[] = [];
  for (let f = desde; f <= hasta; f = addDays(f, 1)) out.push(f);
  return out;
}

/** Cómo se llama cada día de la tira para el lector de pantalla: en pantalla, que ya pasó o que aún no lo ven lo dice su ropa. */
export function nombreEnLaTira(fecha: string, v: Pick<VentanaDeDias, 'hoy' | 'vistaHasta' | 'abiertosAntes'>): string {
  const SENA: Record<EstadoDelDia, string> = { hoy: ', hoy', pasado: ', ya pasó', sinAbrir: ', las alumnas aún no lo ven', abierto: '' };
  return `${elDia(fecha)}${fecha.slice(0, 7) === v.hoy.slice(0, 7) ? '' : ` de ${mes(fecha)}`}${SENA[estadoDelDia(fecha, v)]}`;
}

/**
 * Los días que «Abrir ya» abre además del elegido y que la hoja nombra: los de en medio que las alumnas aún no ven. El
 * servidor los abre todos (`conIntermedios`), también los de descanso (`ventana.descansa`): de esos solo se nombran los que
 * tienen una clase agregada; uno vacío no (el dibujo no cuenta el domingo, p6-linea.js:140).
 */
export function intermediosDe(dia: string, v: Pick<VentanaDeDias, 'vistaHasta' | 'abiertosAntes' | 'descansa' | 'descansosConClase'>): string[] {
  const vacio = (f: string) => v.descansa.includes(weekdayOf(f)) && !v.descansosConClase.includes(f);
  const out: string[] = [];
  for (let f = addDays(v.vistaHasta, 1); f < dia; f = addDays(f, 1)) if (!v.abiertosAntes.includes(f) && !vacio(f)) out.push(f);
  return out;
}

/** «Mié 16»: el día en corto del boleto de «Abrir ya» (`dc6`, p6-linea.js:13). */
export const diaCorto = (fecha: string) => `${mayuscula(DIAS_CORTOS[weekdayOf(fecha)].toLowerCase())} ${numero(fecha)}`;

/** La mañana y la tarde (se parte a las 14:00, `turnoDe`), en orden y sin turnos vacíos. */
export function turnosDe<T extends { time: string }>(clases: readonly T[]): { turno: Turno; clases: T[] }[] {
  return (['manana', 'tarde'] as const).map((turno) => ({ turno, clases: clases.filter((c) => turnoDe(c.time) === turno) })).filter((t) => t.clases.length > 0);
}

type ConCancelada = Pick<ClaseEquipo, 'cancelada'>;
const DE_CIERRE = new Set(['dia', 'manana', 'tarde']);
const esDeCierre = (c: ConCancelada) => c.cancelada !== null && DE_CIERRE.has(c.cancelada.origen);

/** Lo que se pinta como clase: una cerrada con el día, la mañana o la tarde no; una cancelada sola sí, tachada (spec 6.2). */
export const clasesALaVista = <T extends ConCancelada>(clases: readonly T[]) => clases.filter((c) => !esDeCierre(c));

/** Si se cerró el día, la mañana o la tarde (con las dos partes cerradas, el día). */
export function cierreDelDia(clases: readonly ConCancelada[]): 'dia' | 'manana' | 'tarde' | null {
  const o = new Set(clases.filter(esDeCierre).map((c) => c.cancelada!.origen));
  if (o.has('dia') || (o.has('manana') && o.has('tarde'))) return 'dia';
  return o.has('manana') ? 'manana' : o.has('tarde') ? 'tarde' : null;
}

type DelDia = Pick<ClaseEquipo, 'time' | 'startsAt' | 'durationMinutes' | 'status' | 'cancelada'>;
const fin = (c: DelDia) => c.startsAt.getTime() + c.durationMinutes * 60_000;
/** Su hora ya la tiene otra clase en pie: no se puede volver a abrir (`reabrir`, «ocupadas»). */
const ocupada = (c: DelDia, clases: readonly DelDia[]) => clases.some((x) => x.status === 'programada' && x.startsAt.getTime() < fin(c) && fin(x) > c.startsAt.getTime());

/**
 * Las que «Volver a abrir» pone en pie, con la regla del servidor (`reabrir`): cerradas con el día o con esa parte, sin empezar y
 * con su hora libre. Si no hay ninguna, no se ofrece. Lo que no se sabe aquí es si su coach ya no da clases.
 */
export const porReabrir = <T extends DelDia>(clases: readonly T[], parte: 'dia' | Turno, ahora: Date): T[] =>
  clases.filter((c) => esDeCierre(c) && (parte === 'dia' || turnoDe(c.time) === parte) && c.startsAt.getTime() > ahora.getTime() && !ocupada(c, clases));

/**
 * Lo que sigue cerrado a esta hora. Como `cierreDelDia`, pero volver a abrir no toca lo que ya había empezado ni lo que chocó
 * con otra clase, y esas no dejan el día «cerrado» con las demás en pie: de un día que se volvió a abrir queda cerrado, a lo
 * más, el turno que ya no dio ninguna.
 */
export function cierreVigente(clases: readonly DelDia[], ahora: Date): 'dia' | Turno | null {
  const cerradas = clases.filter((c) => esDeCierre(c) && !ocupada(c, clases));
  const empezo = (c: DelDia) => c.startsAt.getTime() <= ahora.getTime();
  const enPie = clases.filter((c) => c.status === 'programada');
  const conElDia = cerradas.filter((c) => c.cancelada!.origen === 'dia');
  if (enPie.every(empezo) || !conElDia.every(empezo)) return cierreDelDia(cerradas);
  const quedan = conElDia.filter((c) => !enPie.some((x) => turnoDe(x.time) === turnoDe(c.time)));
  const turnos = new Set([...cerradas.filter((c) => c.cancelada!.origen !== 'dia').map((c) => c.cancelada!.origen), ...quedan.map((c) => turnoDe(c.time))]);
  return turnos.has('manana') && turnos.has('tarde') ? 'dia' : turnos.has('manana') ? 'manana' : turnos.has('tarde') ? 'tarde' : null;
}

/** El nombre de quien cerró esa parte (`dia`: cualquiera de las tres); `null`, el estudio. */
export function quienCerro(clases: readonly ConCancelada[], parte: 'dia' | 'manana' | 'tarde'): string | null {
  const c = clases.find((x) => esDeCierre(x) && (parte === 'dia' || x.cancelada!.origen === parte));
  return c?.cancelada?.por ?? null;
}

/**
 * Un día cerrado con una clase que ya había empezado y se queda (hoy, al cerrarlo a media mañana): la hora de la primera que
 * se canceló con el cierre, para «Hoy quedó cerrado desde las 9:00 AM» (p1-linea.js:347-350). `null` si no hay ninguna en pie
 * antes: todo el día está cerrado. Las clases, en orden.
 */
export function cerradoDesde(clases: readonly Pick<ClaseEquipo, 'time' | 'status' | 'cancelada'>[]): string | null {
  const i = clases.findIndex(esDeCierre);
  return i > 0 && clases.slice(0, i).some((c) => c.status === 'programada') ? clases[i].time : null;
}

/** La que sigue (`sigueH`, libre-d.js:137): la primera clase de hoy que no ha empezado ni se canceló. */
export function laQueSigue<T extends Pick<ClaseEquipo, 'status' | 'terminada' | 'startsAt'>>(clases: readonly T[], ahora: Date): T | null {
  return clases.find((c) => c.status === 'programada' && !c.terminada && c.startsAt.getTime() > ahora.getTime()) ?? null;
}

/**
 * Lo que dice la tarjeta de sus lugares (`dias6`, `lug`): ya pasó, cuántas llegaron (decisión 10); sin abrir, «Sin abrir»
 * (también a la coach: spec 368); sin ninguno libre (lo apartado no lo está), «Llena»; si no, «n de 5». A la coach, cuántas
 * alumnas tiene.
 */
export function etiquetaDeLugares(c: Pick<ClaseEquipo, 'lugares' | 'terminada'>, estado: EstadoDelDia, esCoach: boolean): string {
  const ocupados = c.lugares.filter((l) => l.reserva).length;
  if (estado === 'pasado' || c.terminada) {
    const n = llegaron(c);
    return ocupados === 0 ? 'Nadie reservó' : n === 1 ? 'Llegó 1' : `Llegaron ${n}`;
  }
  if (estado === 'sinAbrir') return 'Sin abrir';
  if (esCoach) return ocupados === 1 ? '1 alumna' : `${ocupados} alumnas`;
  return hayLugarLibre(c) ? `${ocupados} de ${c.lugares.length}` : 'Llena';
}

/**
 * Cuántos lugares quedan (`quedan`, p6-linea.js:20): el renglón de la ficha ancha (`d-gc`) y el de «La que sigue». En lo que
 * ya pasó y en un día sin abrir no hay: ahí va lo de `etiquetaDeLugares`, una sola vez (D-54).
 */
export function quedanDeClase(c: Pick<ClaseEquipo, 'lugares' | 'terminada'>, estado: EstadoDelDia): string | null {
  return estado === 'pasado' || estado === 'sinAbrir' || c.terminada ? null : textoLugares(c);
}

/** Los textos del día sin clases (abrir6, el domingo; spec 6.2, «Vacío»). */
export function fraseVacio(o: { pasado: boolean; esCoach: boolean; descansa: boolean; nombreDia: string }): { titulo: string; texto: string } {
  const titulo = o.esCoach ? (o.pasado ? 'No diste clases este día' : 'No das clases este día') : o.pasado ? 'No hubo clases este día' : 'No hay clases este día';
  return { titulo, texto: o.descansa ? `El ${o.nombreDia} el estudio descansa.` : 'Elige otro día arriba.' };
}
