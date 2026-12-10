import { MONTHS, timeLabel } from '@/lib/booking/time';
import type { ClaseDeLaSemana, DiaDeLaSemana } from '@/lib/equipo/semana';
import { elDia, juntar, sePuedeAbrir } from './dia';
import type { VentanaDeDias } from './ventana';

/*
 * Lo puro de la semana en computadora (spec 6.2; dibujo `sem-pc`, p1-linea.js:158-219, y `sem6`, p6-linea.js:158-187): sus
 * textos, sus renglones y qué días se pueden abrir ya.
 */

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'] as const;
const DICHAS = ['', 'una', 'dos', 'tres'] as const;
const numero = (fecha: string) => Number(fecha.slice(8, 10));
const mes = (fecha: string) => Number(fecha.slice(5, 7)) - 1;
const cuenta = (k: number, uno: string, varios: string) => (k === 1 ? `1 ${uno}` : `${k} ${varios}`);
const enPie = (c: Pick<ClaseDeLaSemana, 'status'>) => c.status === 'programada';
const faltas = (k: number) => (k > 0 ? ` · ${cuenta(k, 'faltó', 'faltaron')}` : '');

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
  const inicio = `${o.esCoach ? (o.pasada ? 'Diste ' : 'Das ') : ''}${cuenta(clases.length, 'clase', 'clases')}`;
  const ocupados = clases.reduce((s, c) => s + c.ocupados, 0);
  if (o.pasada) {
    const f = clases.reduce((s, c) => s + (c.faltaron ?? 0), 0);
    return `${inicio} · llegaron ${ocupados - f} de ${ocupados}${faltas(f)}`;
  }
  const cupo = clases.reduce((s, c) => s + c.cupo, 0);
  const llenas = clases.filter((c) => c.ocupados >= c.cupo).length;
  return `${inicio} · van ${ocupados} de ${cupo} lugares${llenas > 0 ? ` · ${cuenta(llenas, 'llena', 'llenas')}` : ''}`;
}

/**
 * El pie de un día que ya pasó, «4 llegaron · 1 faltó»: el número va en grande y aparte (`b1-w1-p b6-wp`, p6-linea.js:173);
 * en singular «llegó» y «faltó»; las faltas solo si hubo.
 */
export function resumenDelDia(d: Pick<DiaDeLaSemana, 'clases'>): { n: number; texto: string } {
  const clases = d.clases.filter(enPie);
  const f = clases.reduce((s, c) => s + (c.faltaron ?? 0), 0);
  const n = clases.reduce((s, c) => s + c.ocupados, 0) - f;
  return { n, texto: `${n === 1 ? 'llegó' : 'llegaron'}${faltas(f)}` };
}

/** Lo que dice el lector de una clase pasada: «3 llegaron y 1 faltó» (p6-linea.js:172). */
export function llegaronDeClase(c: Pick<ClaseDeLaSemana, 'ocupados' | 'faltaron'>): string {
  if (c.ocupados === 0) return 'sin reservas';
  const f = c.faltaron ?? 0;
  return `${cuenta(c.ocupados - f, 'llegó', 'llegaron')}${f > 0 ? ` y ${cuenta(f, 'faltó', 'faltaron')}` : ''}`;
}

/** Lo que dice el lector de cada clase (`semEt`, p1-linea.js:201-202): la hora, con quién si el turno se reparte y cómo va. */
export function etiquetaDeClase(c: Pick<ClaseDeLaSemana, 'time' | 'coach' | 'ocupados' | 'cupo' | 'faltaron' | 'status' | 'terminada'>, conCoach = false): string {
  const quedan = c.cupo - c.ocupados;
  const como = !enPie(c) ? 'cancelada' : c.terminada ? llegaronDeClase(c) : quedan <= 0 ? 'llena' : quedan === 1 ? 'queda 1 lugar' : `quedan ${quedan} lugares`;
  return `${timeLabel(c.time)}${conCoach ? ` con ${c.coach.first}` : ''}, ${como}`;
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

/** Lo que dice el aviso después de «Deshacer» la semana: los días con reservas se quedan abiertos (spec 11; texto de la duda 25 del plan). */
export function textoDeshacerSemana(siguenAbiertos: readonly string[]): string {
  if (siguenAbiertos.length === 0) return 'Listo, quedó como estaba.';
  const dias = juntar(siguenAbiertos.map((f) => `el ${elDia(f)}`));
  const Dias = dias.charAt(0).toUpperCase() + dias.slice(1);
  return siguenAbiertos.length === 1 ? `Listo. ${Dias} se queda abierto: ya tiene reservas.` : `Listo. ${Dias} se quedan abiertos: ya tienen reservas.`;
}
