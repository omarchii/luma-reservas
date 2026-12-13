import { addDays, weekdayOf } from '@/lib/booking/time';
import { TURNOS, turnoDe, type Turno } from '@/lib/booking/turno';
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

type DelDia = Pick<ClaseEquipo, 'time' | 'startsAt' | 'durationMinutes' | 'status' | 'cancelada'>;
const enPie = (c: Pick<ClaseEquipo, 'status'>) => c.status === 'programada';
const fin = (c: DelDia) => c.startsAt.getTime() + c.durationMinutes * 60_000;
/** Su hora ya la tiene otra clase en pie: no se puede volver a abrir (`reabrir`, «ocupadas»). */
const ocupada = (c: DelDia, clases: readonly DelDia[]) => clases.some((x) => enPie(x) && x.startsAt.getTime() < fin(c) && fin(x) > c.startsAt.getTime());

/**
 * Las que «Volver a abrir» pone en pie, con la regla del servidor (`reabrir`): cerradas con el día o con esa parte, sin empezar,
 * con su hora libre y con su coach dando clases. Si no hay ninguna, no se ofrece.
 */
export const porReabrir = <T extends DelDia>(clases: readonly T[], parte: 'dia' | Turno, ahora: Date): T[] =>
  clases.filter((c) => esDeCierre(c) && (parte === 'dia' || turnoDe(c.time) === parte) && c.startsAt.getTime() > ahora.getTime() && !c.cancelada!.sinCoach && !ocupada(c, clases));

/**
 * Los turnos que siguen cerrados. Volver a abrir deja canceladas las que ya habían empezado, las que chocan con otra y las de una
 * coach que ya no da clases: eso solo no cierra el turno. Está cerrado si aún queda algo que abrir en él o si, después de la
 * primera que se cerró, ya no hubo ninguna en pie. Así dice lo mismo al volverse a abrir, en la noche y al día siguiente.
 */
export function turnosCerrados(clases: readonly DelDia[], ahora: Date): Set<Turno> {
  return new Set(
    TURNOS.filter((turno) => {
      const suyas = clases.filter((c) => turnoDe(c.time) === turno);
      // Sin ninguna en pie en el turno, también cuentan las de una coach que ya no da clases: el turno sí se cerró.
      const cerradas = suyas.filter((c) => esDeCierre(c) && !ocupada(c, clases) && !(suyas.some(enPie) && c.cancelada!.sinCoach));
      if (cerradas.length === 0) return false;
      const desde = Math.min(...cerradas.map((c) => c.startsAt.getTime()));
      return porReabrir(clases, turno, ahora).length > 0 || !suyas.some((c) => enPie(c) && c.startsAt.getTime() > desde);
    }),
  );
}

/**
 * Lo que sigue cerrado: el día si lo están los dos turnos, o el único con clases si se cerró el día entero (a la coach, que no ve
 * las de las demás, «La tarde» no se le dice «el día»).
 */
export function cierreVigente(clases: readonly DelDia[], ahora: Date): 'dia' | Turno | null {
  const [uno, otro] = turnosCerrados(clases, ahora);
  if (!uno || otro) return uno ? 'dia' : null;
  const suya = (c: DelDia) => turnoDe(c.time) === uno;
  const soloEse = clases.every((c) => suya(c) || (!enPie(c) && !esDeCierre(c)));
  return soloEse && clases.some((c) => suya(c) && c.cancelada?.origen === 'dia') ? 'dia' : uno;
}

/** El nombre de quien cerró esa parte (`dia`: cualquiera de las tres); `null`, el estudio. */
export function quienCerro(clases: readonly ConCancelada[], parte: 'dia' | 'manana' | 'tarde'): string | null {
  const c = clases.find((x) => esDeCierre(x) && (parte === 'dia' || x.cancelada!.origen === parte));
  return c?.cancelada?.por ?? null;
}

/**
 * Un día cerrado con una clase que ya había empezado y se queda (hoy, al cerrarlo a media mañana): la hora de la primera que
 * se canceló con el cierre, para «Hoy quedó cerrado desde las 9:00 AM» (p1-linea.js:347-350). `null` si no hay ninguna en pie
 * antes: todo el día está cerrado. Las clases, en orden. Con más de una en pie (la mañana y la tarde cerradas, cada una con la
 * suya empezada), desde la primera que ya no va después de la **última** en pie: lo mismo que el Inicio (grupo I del 2B, y que
 * Clases diga lo mismo: decisión del usuario del 2026-12-12). Sin ninguna cerrada después de la última en pie, `null`, como el
 * Inicio (`desdeLaQueQuedo`).
 */
export function cerradoDesde(clases: readonly Pick<ClaseEquipo, 'time' | 'status' | 'cancelada'>[]): string | null {
  const i = clases.findIndex(esDeCierre);
  if (i <= 0 || !clases.slice(0, i).some((c) => c.status === 'programada')) return null;
  return clases.slice(ultimaEnPie(clases) + 1).find(esDeCierre)?.time ?? null;
}

/** El lugar de la última clase en pie del día (-1 si no hay). Las clases, en orden. La usa también el Inicio (cierre.ts). */
export function ultimaEnPie(clases: readonly Pick<ClaseEquipo, 'status'>[]): number {
  for (let i = clases.length - 1; i >= 0; i--) if (clases[i].status === 'programada') return i;
  return -1;
}

/** La que sigue (`sigueH`, libre-d.js:137): la primera clase de hoy que no ha empezado ni se canceló. */
export function laQueSigue<T extends Pick<ClaseEquipo, 'status' | 'terminada' | 'startsAt'>>(clases: readonly T[], ahora: Date): T | null {
  return clases.find((c) => c.status === 'programada' && !c.terminada && c.startsAt.getTime() > ahora.getTime()) ?? null;
}

/**
 * Lo que dice la tarjeta de sus lugares (`dias6`, `lug`): un día que ya pasó, cuántas llegaron (decisión 10); sin abrir,
 * «Sin abrir» (también a la coach: spec 368); sin ninguno libre (lo apartado no lo está), «Llena»; si no, «n de 5». La de hoy
 * que ya terminó, con su lista o sin ella, los lugares que se reservaron, nunca «Llena» ni «Llegaron» (decisión del usuario
 * del 2026-12-11: como el dibujo `ya8`, «5 de 5 · Ya terminó»); cuántas llegaron lo dice la clase al abrirla. A la coach, ahí,
 * cuántas alumnas tiene (bloque 8, `fin8`; `nAl`, libre-d.js:151) y, junto a la figura de la ficha, la etiqueta de Gerencia.
 */
export function etiquetaDeLugares(c: Pick<ClaseEquipo, 'lugares' | 'terminada'>, estado: EstadoDelDia, esCoach: boolean): string {
  const ocupados = c.lugares.filter((l) => l.reserva).length;
  if (estado === 'hoy' && c.terminada) {
    if (ocupados === 0) return 'Nadie reservó';
    if (esCoach) return ocupados === 1 ? '1 alumna' : `${ocupados} alumnas`;
    return `${ocupados} de ${c.lugares.length}`;
  }
  if (estado === 'pasado' || c.terminada) {
    const n = llegaron(c);
    return ocupados === 0 ? 'Nadie reservó' : n === 1 ? 'Llegó 1' : `Llegaron ${n}`;
  }
  if (estado === 'sinAbrir') return 'Sin abrir';
  if (esCoach) return ocupados === 1 ? '1 alumna' : `${ocupados} alumnas`;
  return hayLugarLibre(c) ? `${ocupados} de ${c.lugares.length}` : 'Llena';
}

type ConFila = Pick<ClaseEquipo, 'lugares' | 'terminada'> & { fila?: readonly unknown[] };
const yaNoVa = (c: Pick<ClaseEquipo, 'terminada'>, estado: EstadoDelDia) => estado === 'pasado' || estado === 'sinAbrir' || c.terminada;

/**
 * Cuántas esperan en una clase llena que no ha terminado (`c.w`, libre-d.js:35 y 134; bloque 8, `espera8`): las de su lista
 * de espera, como «En espera» en la clase. Con lugar libre, terminada o en un día sin abrir, 0.
 */
export function enEsperaDeClase(c: ConFila, estado: EstadoDelDia): number {
  return yaNoVa(c, estado) || hayLugarLibre(c) ? 0 : (c.fila?.length ?? 0);
}

/**
 * Cuántos lugares quedan (`quedan`, p6-linea.js:20): el renglón de la ficha ancha (`d-gc`) y el de «La que sigue»; llena y
 * con lista de espera, «Llena · 1 en espera» (`espera8`). En lo que ya pasó y en un día sin abrir no hay: ahí va lo de
 * `etiquetaDeLugares`, una sola vez (D-54).
 */
export function quedanDeClase(c: ConFila, estado: EstadoDelDia): string | null {
  if (yaNoVa(c, estado)) return null;
  const w = enEsperaDeClase(c, estado);
  return w ? `${textoLugares(c)} · ${w} en espera` : textoLugares(c);
}

/** Los textos del día sin clases (abrir6, el domingo; spec 6.2, «Vacío»). */
export function fraseVacio(o: { pasado: boolean; esCoach: boolean; descansa: boolean; nombreDia: string }): { titulo: string; texto: string } {
  const titulo = o.esCoach ? (o.pasado ? 'No diste clases este día' : 'No das clases este día') : o.pasado ? 'No hubo clases este día' : 'No hay clases este día';
  return { titulo, texto: o.descansa ? `El ${o.nombreDia} el estudio descansa.` : 'Elige otro día arriba.' };
}
