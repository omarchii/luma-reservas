import type { ParteDelDia } from '@/lib/booking/class-cancel';
import { laHora } from '@/lib/booking/time';
import { turnoDe } from '@/lib/booking/turno';
import type { ClaseEquipo } from '@/lib/equipo/dia';
import { textoAvisamos } from './cancelar-clase';
import { elDia } from './dia';
import { cuandoEsElDia, sinDetalle, sinInternet, textoDeFallo, yLesAvisamos } from './textos';

/*
 * Cerrar un día y volver a abrirlo (spec 6.2; bloque 1, `cerrarP`). Aquí se cuenta lo que se cancela para decirlo antes; lo que
 * se cancela lo decide el servidor (`closeDay`), que recibe las clases que se enseñaron y frena si ya no son esas.
 */

export type Parte = ParteDelDia;
export const OPCIONES_PARTE: readonly { value: Parte; label: string }[] = [
  { value: 'dia', label: 'Todo el día' },
  { value: 'manana', label: 'La mañana' },
  { value: 'tarde', label: 'La tarde' },
];

/**
 * Falló el servidor: cerrar es todo o nada, así que nadie recibió aviso (p1-linea.js:355). Decisión del usuario del 2026-12-11:
 * el error al cerrar vuelve a decirlo; el de volver a abrir se queda corto.
 */
export const NO_SE_PUDO_CERRAR = 'No se pudo cerrar y nadie recibió aviso. Vuelve a intentar.';
/** Falló el servidor, pero un intento de antes se quedó sin respuesta: ese pudo haberles avisado. */
export const NO_SE_PUDO_CERRAR_SIN_SABER = 'No se pudo cerrar. Vuelve a intentar.';
/** Alguien agregó, movió o canceló una clase, o ya empezó la primera: la hoja ya enseña lo de ahora. */
export const EL_DIA_CAMBIO = 'El día cambió mientras lo veías. Revisa otra vez qué se cancela.';
/** Lo mismo que dice el servidor (`SIN_CLASES_POR_CANCELAR`). */
export const NADA_QUE_CERRAR = 'Ese día ya no tiene clases por cancelar.';
/** Igual al volver a abrir (decisión del usuario del 2026-12-11). */
export const NO_SE_PUDO_REABRIR = 'No se pudo abrir. Vuelve a intentar.';
/** El servidor no falla si todas chocan: `reabiertas` llega en cero. */
export const NO_SE_ABRIO = 'No se abrió: a esa hora ya hay otra clase.';

type Para = Pick<ClaseEquipo, 'id' | 'time' | 'startsAt' | 'status' | 'lugares' | 'siSeCancela'>;
const enLaParte = (c: Pick<Para, 'time'>, p: Parte) => p === 'dia' || turnoDe(c.time) === p;
const enPie = (c: Pick<Para, 'status'>) => c.status === 'programada';
type DeHora = Pick<Para, 'time' | 'startsAt' | 'status'>;

/** Las que se cancelan: en pie, de esa parte y sin empezar (la misma regla de `closeDay`). */
export const seCierran = <T extends DeHora>(clases: readonly T[], p: Parte, ahora: Date): T[] =>
  clases.filter((c) => enPie(c) && enLaParte(c, p) && c.startsAt.getTime() > ahora.getTime());
/** Las de esa parte que ya empezaron: se quedan. */
export const empezadas = <T extends DeHora>(clases: readonly T[], p: Parte, ahora: Date): T[] =>
  clases.filter((c) => enPie(c) && enLaParte(c, p) && c.startsAt.getTime() <= ahora.getTime());

/**
 * Qué pasa si se cierra esa parte. Las alumnas se cuentan una vez aunque tengan dos clases ese día, como las cuenta el servidor.
 * `recuperan`: las que tienen lugar y la que canceló tarde y le costó, menos a la que el equipo ya se la había devuelto.
 */
export function quePasa(clases: readonly Para[], p: Parte, ahora: Date) {
  const se = seCierran(clases, p, ahora);
  const avisadas = new Set(se.flatMap((c) => c.siSeCancela?.avisadas ?? [])).size;
  const conLugar = new Set(se.flatMap((c) => c.lugares.flatMap((l) => (l.reserva ? [l.reserva.alumna.id] : [])))).size;
  const regresan = se.reduce((n, c) => n + (c.siSeCancela?.regresan ?? 0), 0);
  return { clases: se.length, avisadas, recuperan: Math.min(avisadas, regresan), tarde: avisadas > conLugar ? textoAvisamos(conLugar, avisadas) : null };
}

/** La pista sale solo si la mañana y la tarde tienen qué cerrar; si no, se cierra el día: lo que queda. */
export function partesParaCerrar(clases: readonly DeHora[], ahora: Date): Parte[] {
  const hay = (p: Parte) => seCierran(clases, p, ahora).length > 0;
  return hay('manana') && hay('tarde') ? ['dia', 'manana', 'tarde'] : ['dia'];
}

/** Un intento sin respuesta sí cerró: todas las que mandó están canceladas con un cierre. */
export const yaSeCerraron = (clases: readonly Pick<ClaseEquipo, 'id' | 'cancelada'>[], ids: readonly string[]) =>
  ids.every((id) => ['dia', 'manana', 'tarde'].includes(clases.find((c) => c.id === id)?.cancelada?.origen ?? ''));

/** Un intento sin respuesta sí volvió a abrir: alguna de las que iba a abrir ya está en pie (otra pudo no volver). */
export const yaSeReabrio = (clases: readonly Pick<ClaseEquipo, 'id' | 'status'>[], ids: readonly string[]) => clases.some((c) => enPie(c) && ids.includes(c.id));

export const tituloCerrar = (dia: string, hoy: string) => (dia === hoy ? `¿Cerrar hoy, ${elDia(dia)}?` : `¿Cerrar el ${elDia(dia)}?`);
const PARTE = { dia: 'el día', manana: 'la mañana', tarde: 'la tarde' } as const;
export const botonCerrar = (p: Parte) => `Sí, cerrar ${PARTE[p]}`;

/** Por qué una clase de esa parte no se tacha. */
export function yaEmpezo(clases: readonly Pick<ClaseEquipo, 'time'>[]): string | null {
  if (clases.length === 0) return null;
  return clases.length === 1 ? `La de ${laHora(clases[0].time)} ya empezó: se queda.` : 'Las que ya empezaron se quedan.';
}

type Cual = { parte: Parte; dia: string; hoy: string };
/** «hoy», «el jueves 10», «la mañana de hoy», «la tarde del jueves 10». */
function cual({ parte, dia, hoy }: Cual): string {
  if (parte === 'dia') return dia === hoy ? 'hoy' : `el ${elDia(dia)}`;
  return `${PARTE[parte]} ${dia === hoy ? 'de hoy' : `del ${elDia(dia)}`}`;
}
/** Igual, al empezar una frase. */
const cualMayuscula = (q: Cual) => (q.parte === 'dia' ? cuandoEsElDia(q.dia, q.hoy) : cual(q).replace(/^l/, 'L'));
const cerrado = (p: Parte) => (p === 'dia' ? 'cerrado' : 'cerrada');

/** `avisadas`: a cuántas avisó el servidor; 0 si no se sabe (se quedó sin respuesta). */
export const textoListoCerrar = (q: Cual & { avisadas: number }) => `Listo. ${cualMayuscula(q)} quedó ${cerrado(q.parte)}${yLesAvisamos(q.avisadas)}.`;

/** El error de la hoja al cerrar. `null`: no llegó respuesta. `perdido`: un intento de antes se quedó sin respuesta. */
export const errorAlCerrar = (r: { message: string } | null, perdido = false) =>
  r ? textoDeFallo(r, perdido ? NO_SE_PUDO_CERRAR_SIN_SABER : NO_SE_PUDO_CERRAR) : sinInternet('No se pudo cerrar');
/** Al volver a abrir, lo que dijo el servidor si dice qué pasó; si no, el renglón corto, también sin respuesta. */
export const errorAlReabrir = (r: { message: string } | null) => textoDeFallo(r, NO_SE_PUDO_REABRIR);

/** Lo mismo en un aviso, si cerraron la hoja mientras guardaba: dice de qué día habla, porque la hoja ya no está. */
export function noSeCerro(r: { message: string } | null, q: Cual, perdido = false): string {
  const no = `No se pudo cerrar ${cual(q)}`;
  if (!r) return sinInternet(no);
  if (!sinDetalle(r.message)) return `${no}. ${r.message}`;
  return perdido ? `${no}. Vuelve a intentar.` : `${no} y nadie recibió aviso. Vuelve a intentar.`;
}
export function noSeReabrio(r: { message: string } | null, q: Cual): string {
  const no = `No se pudo volver a abrir ${cual(q)}`;
  if (!r) return sinInternet(no);
  return `${no}. ${sinDetalle(r.message) ? 'Vuelve a intentar.' : r.message}`;
}

export const tituloReabrir = (q: Cual) => `¿Volver a abrir ${cual(q)}?`;
export const botonReabrir = (p: Parte) => `Sí, volver a abrir ${PARTE[p]}`;

const noAbrieron = (n: number, porque: string) => (n <= 0 ? '' : ` ${n === 1 ? 'Una clase no se abrió' : `${n} clases no se abrieron`}: ${porque}.`);
/** Con lo que no se pudo abrir y por qué (`Reabiertas`, src/lib/booking/reabrir.ts). */
export const textoListoReabrir = (q: Cual & { ocupadas: number; sinCoach: number }) =>
  `Listo. ${cualMayuscula(q)} vuelve a estar ${q.parte === 'dia' ? 'abierto' : 'abierta'}.${noAbrieron(q.ocupadas, 'a esa hora ya hay otra')}${noAbrieron(q.sinCoach, 'su coach ya no da clases')}`;
