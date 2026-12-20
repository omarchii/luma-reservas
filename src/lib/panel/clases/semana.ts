import { HORAS_PARA_ABRIR } from '@/lib/booking/huecos';
import { laHora, MONTHS, studioInstant, timeLabel } from '@/lib/booking/time';
import { TURNOS, turnoDe, type Turno } from '@/lib/booking/turno';
import type { ClaseDeLaSemana, DiaDeLaSemana } from '@/lib/equipo/semana';
import { MESES } from '@/lib/fechas-es';
import { tomadosDeSemana } from '@/lib/panel/lugares';
import { plural } from '@/lib/text';
import { textoListoAbrirYa } from './abrir-ya';
import { cierreVigente, clasesALaVista, elDia, intermediosDe, sePuedeAbrir, turnosCerrados } from './dia';
import type { VentanaDeDias } from './ventana';

/*
 * Lo puro de la semana en computadora (spec 6.2; dibujo `sem-pc`, p1-linea.js:158-219, y `sem6`, p6-linea.js:158-187): sus
 * textos, sus renglones y qué días se pueden abrir ya.
 */

const DICHAS = ['', 'una', 'dos', 'tres'] as const;
const numero = (fecha: string) => Number(fecha.slice(8, 10));
const mes = (fecha: string) => Number(fecha.slice(5, 7)) - 1;
const enPie = (c: Pick<ClaseDeLaSemana, 'status'>) => c.status === 'programada';
const faltas = (k: number) => (k > 0 ? ` · ${plural(k, 'faltó', 'faltaron')}` : '');

/** «Esta semana», «La semana que sigue», «La semana pasada», «Hace dos semanas», «Hace 4 semanas», «En dos semanas». */
export function tituloDeSemana(lunes: string, lunesDeHoy: string): string {
  const k = Math.round((Date.parse(lunes) - Date.parse(lunesDeHoy)) / (7 * 86_400_000));
  if (k === 0) return 'Esta semana';
  if (k === 1) return 'La semana que sigue';
  if (k === -1) return 'La semana pasada';
  const cuantas = Math.abs(k) < DICHAS.length ? DICHAS[Math.abs(k)] : String(Math.abs(k));
  return k < 0 ? `Hace ${cuantas} semanas` : `En ${cuantas} semanas`;
}

/** «Del 7 al 12 de diciembre» o, entre dos meses, «Del 30 de nov al 5 de dic». */
export function rangoLargo(fechas: readonly string[]): string {
  const a = fechas[0];
  const b = fechas[fechas.length - 1];
  return mes(a) === mes(b)
    ? `Del ${numero(a)} al ${numero(b)} de ${MESES[mes(b)]}`
    : `Del ${numero(a)} de ${MONTHS[mes(a)]} al ${numero(b)} de ${MONTHS[mes(b)]}`;
}

/** El renglón de la foto: lo que viene («van X de Y lugares») o lo que pasó («llegaron X de Y»; decisión 10). */
export function resumenDeSemana(dias: readonly Pick<DiaDeLaSemana, 'clases'>[], o: { esCoach: boolean; pasada: boolean }): string {
  const clases = dias.flatMap((d) => d.clases.filter(enPie));
  if (clases.length === 0) return o.esCoach ? (o.pasada ? 'No diste clases' : 'No das clases') : 'Sin clases';
  const inicio = `${o.esCoach ? (o.pasada ? 'Diste ' : 'Das ') : ''}${plural(clases.length, 'clase', 'clases')}`;
  const ocupados = clases.reduce((s, c) => s + c.ocupados, 0);
  if (o.pasada) {
    const f = clases.reduce((s, c) => s + (c.faltaron ?? 0), 0);
    return `${inicio} · llegaron ${ocupados - f} de ${ocupados}${faltas(f)}`;
  }
  // Lo que viene cuenta también los lugares apartados mientras pagan (H8), como el día.
  const cupo = clases.reduce((s, c) => s + c.cupo, 0);
  const tomados = clases.reduce((s, c) => s + tomadosDeSemana(c), 0);
  const llenas = clases.filter((c) => tomadosDeSemana(c) >= c.cupo).length;
  return `${inicio} · van ${tomados} de ${cupo} lugares${llenas > 0 ? ` · ${plural(llenas, 'llena', 'llenas')}` : ''}`;
}

/**
 * El pie de un día que ya pasó, «4 llegaron · 1 faltó»: el número va en grande y aparte (`b1-w1-p b6-wp`, p6-linea.js:173);
 * en singular «llegó» y «faltó»; las faltas solo si hubo.
 */
export function resumenDelDia(d: Pick<DiaDeLaSemana, 'clases'>): { n: number; texto: string; faltaron: string | null } {
  const clases = d.clases.filter(enPie);
  const f = clases.reduce((s, c) => s + (c.faltaron ?? 0), 0);
  const n = clases.reduce((s, c) => s + c.ocupados, 0) - f;
  return { n, texto: n === 1 ? 'llegó' : 'llegaron', faltaron: f > 0 ? plural(f, 'faltó', 'faltaron') : null };
}

/** Lo que dice el lector de una clase pasada: «3 llegaron y 1 faltó» (p6-linea.js:172). */
export function llegaronDeClase(c: Pick<ClaseDeLaSemana, 'ocupados' | 'faltaron'>): string {
  if (c.ocupados === 0) return 'sin reservas';
  const f = c.faltaron ?? 0;
  return `${plural(c.ocupados - f, 'llegó', 'llegaron')}${f > 0 ? ` y ${plural(f, 'faltó', 'faltaron')}` : ''}`;
}

/**
 * Lo que dice el lector de cada clase (`semEt`, p1-linea.js:201-202): la hora, con quién si el turno se reparte y cómo va.
 * `sinAbrir`: de un día que las alumnas aún no ven y no se abrió sola (crítica 1, F1; `c1-a.js:119`).
 */
export function etiquetaDeClase(
  c: Pick<ClaseDeLaSemana, 'time' | 'coach' | 'ocupados' | 'cupo' | 'faltaron' | 'status' | 'terminada' | 'sinMarcar' | 'enPago'>,
  conCoach = false,
  sinAbrir = false,
): string {
  const quedan = c.cupo - tomadosDeSemana(c);
  const como = !enPie(c)
    ? 'cancelada'
    : sinAbrir
      ? 'sin abrir'
      : c.terminada && c.sinMarcar
        ? `${c.ocupados} de ${c.cupo}, ya terminó`
        : c.terminada
          ? llegaronDeClase(c)
          : quedan <= 0
            ? 'llena'
            : quedan === 1
              ? 'queda 1 lugar'
              : `quedan ${quedan} lugares`;
  return `${timeLabel(c.time)}${conCoach ? ` con ${c.coach.short}` : ''}, ${como}`;
}

/** «8:00»: la hora como va en su renglón; AM o PM lo dice el turno de arriba, «Mañana» o «Tarde» (`hh`, p1-linea.js:185). */
export const horaCorta = (time: string) => timeLabel(time).replace(/ [AP]M$/, '');

type DiaPorAbrir = Pick<DiaDeLaSemana, 'fecha' | 'pasado' | 'abierto'>;

/** «Abrir ya» en un día: si las alumnas aún no lo ven y ya está armado (el servidor rechaza los de después, `sePuedeAbrir`). */
export const sePuedeAbrirYa = (d: DiaPorAbrir, v: Pick<VentanaDeDias, 'armadoHasta'>) => !d.pasado && !d.abierto && sePuedeAbrir(d.fecha, v);

/** Los días que abre «Abrir ya toda la semana» (los demás los salta `abrirSemana`, src/lib/booking/abrir-dias.ts). */
export const porAbrir = <D extends DiaPorAbrir>(dias: readonly D[], v: Pick<VentanaDeDias, 'armadoHasta'>) => dias.filter((d) => sePuedeAbrirYa(d, v));

/**
 * Hasta qué día pueden reservar, de los que se ven, con `recien` ya abiertos: el último abierto. El servidor también abre el
 * domingo aunque no salga en la semana, y nombrarlo confunde.
 */
export function ultimoAbierto(dias: readonly Pick<DiaDeLaSemana, 'fecha' | 'abierto'>[], recien: readonly string[]): string {
  return dias.findLast((d) => d.abierto || recien.includes(d.fecha))?.fecha ?? recien[recien.length - 1];
}

/** Lo que hace falta saber de la ventana para decir qué días ven ya las alumnas. */
export type VentanaDelListo = Pick<VentanaDeDias, 'vistaHasta' | 'abiertosAntes' | 'descansa' | 'descansosConClase'>;

/**
 * El «Listo» de «Abrir ya toda la semana», con `recien` ya abiertos. A diferencia de «Abrir ya», no abre los días de antes de
 * esa semana: si queda alguno que las alumnas no ven, «hasta el …» sería falso y se dice de qué día a qué día (texto
 * confirmado por el usuario, 2026-12-11).
 */
export function textoListoSemana(dias: readonly Pick<DiaDeLaSemana, 'fecha' | 'abierto'>[], recien: readonly string[], v: VentanaDelListo): string {
  const hasta = ultimoAbierto(dias, recien);
  const desde = recien.find((f) => dias.some((d) => d.fecha === f)) ?? hasta;
  if (intermediosDe(desde, v).length === 0) return textoListoAbrirYa(hasta);
  if (desde === hasta) return `Listo. Las alumnas ya pueden reservar el ${elDia(hasta)}.`;
  const con = (f: string) => (mes(desde) === mes(hasta) ? elDia(f) : `${elDia(f)} de ${MESES[mes(f)]}`);
  return `Listo. Las alumnas ya pueden reservar del ${con(desde)} al ${con(hasta)}.`;
}

/** Un turno de la tarjeta de un día; `dia`: el día entero cerrado, en lugar de los dos. `cerrado`: ahí va «Cerrado», después de sus clases. */
export type TurnoDeLaSemana<T> = { turno: Turno | 'dia'; clases: T[]; huecos: string[]; cerrado: boolean };

type ConCierre = Pick<ClaseDeLaSemana, 'time' | 'durationMinutes' | 'status' | 'cancelada'>;
/** Las clases de la semana no traen su instante: sale de su día y su hora. */
const conInstante = <T extends ConCierre>(d: { fecha: string; clases: readonly T[] }) => d.clases.map((c) => ({ ...c, startsAt: studioInstant(d.fecha, c.time) }));
/** El día entero está cerrado, sin ninguna en pie: lo mismo que su pantalla del día. */
export const diaCerrado = (d: { fecha: string; clases: readonly ConCierre[] }, ahora: Date) => !d.clases.some(enPie) && cierreVigente(conInstante(d), ahora) === 'dia';

/**
 * Los turnos de un día, con lo cerrado (decisión del usuario, 2026-12-11): un turno cerrado dice solo «Cerrado», sin sus clases
 * canceladas ni sus huecos; el día cerrado lo dice una sola vez. Una clase que ya había empezado al cerrar se queda. Fuera de lo
 * cerrado, una cancelada sola sigue a la vista; las que no volvieron al abrirlo, no, como en el día.
 */
export function turnosDeLaSemana<T extends ConCierre>(d: { fecha: string; clases: readonly T[] }, huecos: readonly string[], ahora: Date): TurnoDeLaSemana<T>[] {
  const conHora = conInstante(d);
  const cierre = cierreVigente(conHora, ahora);
  const cerrados = turnosCerrados(conHora, ahora);
  const turnos = TURNOS.map((turno): TurnoDeLaSemana<T> => {
    const suyas = clasesALaVista(d.clases).filter((c) => turnoDe(c.time) === turno);
    if (cierre !== 'dia' && cierre !== turno) return { turno, clases: suyas, huecos: huecos.filter((h) => turnoDe(h) === turno), cerrado: false };
    return { turno, clases: suyas.filter(enPie), huecos: [], cerrado: cerrados.has(turno) };
  });
  if (cierre !== 'dia') return turnos;
  if (turnos.every((t) => t.clases.length === 0)) return [{ turno: 'dia', clases: [], huecos: [], cerrado: true }];
  const donde = turnos.findLast((t) => t.cerrado && t.clases.length === 0) ?? turnos.findLast((t) => t.cerrado);
  return turnos.map((t) => ({ ...t, cerrado: t === donde }));
}

export const EN_LA: Record<Turno, string> = { manana: 'en la mañana', tarde: 'en la tarde' };

/**
 * Si en ese turno de ese día aún se puede agregar una clase, aunque no tenga horas de siempre: la caja «Agregar una clase ·
 * en la tarde» de un turno vacío (`semVacio`, p1-linea.js:196-197; bloque 8, `sem8`). Como el servidor (`abrirClase`): a
 * cualquier hora en punto de 6:00 AM a 9:00 PM (D-50), hasta lo armado, y solo si alguna hora del turno aún no llega (de las
 * que ya cerraron su reserva, la hoja tacha cada una).
 */
export function seAgregaEnElTurno(fecha: string, turno: Turno, ahora: Date, v: Pick<VentanaDeDias, 'armadoHasta'>): boolean {
  return sePuedeAbrir(fecha, v) && HORAS_PARA_ABRIR.some((h) => turnoDe(h) === turno && studioInstant(fecha, h).getTime() > ahora.getTime());
}
/** Lo que dice el lector en «Cerrado»: «Cerrado el miércoles 23 en la tarde». */
export const etiquetaDeCierre = (fecha: string, turno: Turno | 'dia') => `Cerrado el ${elDia(fecha)}${turno === 'dia' ? '' : ` ${EN_LA[turno]}`}`;

/** Las clases seguidas de una misma coach, juntas bajo su foto (p4). */
export function gruposPorCoach<T extends Pick<ClaseDeLaSemana, 'coach'>>(clases: readonly T[]): { coach: T['coach']; clases: T[] }[] {
  const out: { coach: T['coach']; clases: T[] }[] = [];
  for (const c of clases) {
    const ultimo = out[out.length - 1];
    if (ultimo && ultimo.coach.id === c.coach.id) ultimo.clases.push(c);
    else out.push({ coach: c.coach, clases: [c] });
  }
  return out;
}

/** Una clase o un hueco (`clase` en `null`) a esa hora. */
export type RenglonDelTurno<T> = { hora: string; clase: T | null };

/**
 * Lo que trae un turno con clases, en orden de hora: los grupos por coach, con cada hueco en su lugar (p1-linea.js:213-219).
 * Un hueco antes de la primera clase va bajo la primera coach. Sin clases no hay renglones: ahí el dibujo pone un solo botón.
 */
export function renglonesDelTurno<T extends Pick<ClaseDeLaSemana, 'coach' | 'time'>>(
  clases: readonly T[],
  huecos: readonly string[],
): { coach: T['coach']; renglones: RenglonDelTurno<T>[] }[] {
  if (clases.length === 0) return [];
  const grupos = gruposPorCoach(clases).map((g) => ({ coach: g.coach, renglones: g.clases.map((c): RenglonDelTurno<T> => ({ hora: c.time, clase: c })) }));
  const inicios = grupos.map((g) => g.renglones[0].hora);
  for (const hora of huecos) grupos[Math.max(inicios.findLastIndex((h) => h <= hora), 0)].renglones.push({ hora, clase: null });
  // El orden de `sort` es estable: a la misma hora, la cancelada queda antes que su hueco.
  for (const g of grupos) g.renglones.sort((a, b) => a.hora.localeCompare(b.hora));
  return grupos;
}

/** El aviso de «Deshacer» la semana cuando todo regresó. */
export const QUEDO_COMO_ESTABA = 'Listo, quedó como estaba.';

/** Un renglón del cuadro «Quedó como estaba, menos esto»: `abierto`, un día que sigue abierto; `noEntro`, una hora del horario que no entró. */
export type RenglonDeshecho = { tipo: 'abierto' | 'noEntro'; titulo: string; porque: string };

/**
 * Lo que no regresó al «Deshacer» la semana (`des8`, p8-clases.js:131-135; ELECCIONES-P8 C, 2026-12-11): un renglón por día
 * que se queda abierto porque ya tiene alumnas anotadas (con reserva o en su lista de espera, `deshacerSemana`) y uno por
 * hora del horario que no se creó porque se encimaba con otra clase de ese día (`horasQueNoEntraron`, el único motivo que
 * da el servidor). Primero los días, luego las horas, cada grupo en orden. Vacío: todo regresó.
 */
export function loQueNoRegreso(r: { siguenAbiertos: readonly string[]; horasQueNoEntraron: readonly { fecha: string; hora: string }[] }): RenglonDeshecho[] {
  return [
    ...r.siguenAbiertos.map((f): RenglonDeshecho => ({ tipo: 'abierto', titulo: `El ${elDia(f)} sigue abierto`, porque: 'Ya tiene alumnas anotadas.' })),
    ...r.horasQueNoEntraron.map((h): RenglonDeshecho => ({ tipo: 'noEntro', titulo: `No entró la clase del ${elDia(h.fecha)} a ${laHora(h.hora)}`, porque: 'A esa hora ya hay otra clase.' })),
  ];
}
