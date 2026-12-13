import { laHora } from '@/lib/booking/time';
import type { Filtro } from '../senas';
import { nombreDelDia } from './fechas';

/*
 * Frases y cuentas puras del Inicio. Sin lecturas de la base: las vistas de cliente (`vistas.ts`, «Intentar de nuevo»)
 * importan de aquí, y un archivo que lee la base arrastraría `node:fs` al navegador (segunda revisión, N1).
 */
export const plural = (n: number, una: string, varias: string) => `${n} ${n === 1 ? una : varias}`;

/** Hoy sin clases, en la frase de la foto y en «Las clases de hoy». A la coach se le habla de las suyas: puede que otras sí den. */
export const sinClasesHoy = (esCoach: boolean) => (esCoach ? 'Hoy no das clases.' : 'Hoy no hay clases.');

/** El día entero cerrado (2B, caso C): la frase de la foto y el renglón de «Las clases de hoy», a todo el equipo. */
export const ESTUDIO_CERRADO = 'Hoy el estudio está cerrado.';

/**
 * El renglón del candado de «Las clases de hoy» (2B): el turno cerrado, o el día cerrado con una clase que ya había empezado y
 * se quedó (`desde`, la hora de la primera que ya no va después de ella: el texto de Clases, `AvisoDeCierre`). Sin ninguna clase
 * en pie para quien la ve, es también el renglón solo (regla 3).
 */
export function textoDeCierre(parte: 'dia' | 'manana' | 'tarde', desde: string | null = null): string {
  if (parte === 'manana') return 'La mañana está cerrada.';
  if (parte === 'tarde') return 'La tarde está cerrada.';
  return desde ? `Hoy quedó cerrado desde ${laHora(desde)}.` : ESTUDIO_CERRADO;
}

/** La que sigue, como la dice la frase de la foto: su hora, su coach y si va llena. */
export type QueSigue = { time: string; coach: string; llena: boolean };
/**
 * Lo del día que cuenta la frase de la foto (5.1): clases, lugares tomados, cupo y la que sigue (las cerradas y canceladas no
 * cuentan). `cerrado`: el día entero está cerrado, sin ninguna clase en pie en el estudio (2B, caso C); sin clases en pie para
 * quien la ve, la frase lo dice. Con el día cerrado desde una hora no va: a quien no le quedan clases se le dice «Hoy no das
 * clases.» o «Hoy no hay clases.» (regla 3).
 */
export type FraseDia = { clases: number; tomados: number; cupo: number; sigue: QueSigue | null; cerrado?: boolean };

/** La frase de la foto (5.1). Los casos sin clases, sin «Sigue…» y sin «llena» son propuesta de la spec. */
export function fraseSaludo(d: FraseDia, quien: 'estudio' | 'coach', ancho: 'cel' | 'pc'): string {
  if (d.clases === 0) return d.cerrado ? ESTUDIO_CERRADO : sinClasesHoy(quien === 'coach');
  if (ancho === 'cel') return `${plural(d.clases, 'clase', 'clases')} · van ${d.tomados} de ${d.cupo} lugares`;
  const inicio = `Hoy ${quien === 'coach' ? 'das' : 'hay'} ${plural(d.clases, 'clase', 'clases')} y van ${d.tomados} de ${d.cupo} lugares.`;
  if (!d.sigue) return inicio;
  const llena = d.sigue.llena ? ', llena' : '';
  return quien === 'coach' ? `${inicio} Sigue la de ${laHora(d.sigue.time)}${llena}.` : `${inicio} Sigue ${d.sigue.coach} a ${laHora(d.sigue.time)}${llena}.`;
}

/** La que sigue a esta hora: de las que aún no empezaban al leer (`siguen`, en orden), la primera que todavía no empieza. */
export function sigueA(siguen: readonly (QueSigue & { startsAt: Date })[], ahora: Date): QueSigue | null {
  const s = siguen.find((x) => x.startsAt.getTime() > ahora.getTime());
  return s ? { time: s.time, coach: s.coach, llena: s.llena } : null;
}

/** Lo más largo de la nota para la alumna al contestar «No» una pausa (decisión 13). `teamNote` no tenía tope. */
export const NOTA_PAUSA_MAX = 280;

/** El aviso de «no se ha enterado» ya no aplica: la hoja se cierra, dice esto y la tarjeta se va (spec, sección 6). */
export const YA_NO_HACE_FALTA = 'Ya no hace falta avisarle.';

export type Grupo = 'vencen_pronto' | 'sin_venir' | 'solo_muestra';

/** Para seguimiento: los tres grupos en su orden, sin los que están en 0 (5.6). Cuenta alumnas, no paquetes. */
export function seguimientoDe(c: Record<Filtro, number>): { clave: Grupo; n: number }[] {
  return (['vencen_pronto', 'sin_venir', 'solo_muestra'] as const).map((clave) => ({ clave, n: c[clave] })).filter((x) => x.n > 0);
}

/** El texto bajo cada número (5.6 y 5.7). */
export function textoDe(clave: Grupo | 'nuevas', n: number, sinVenirDias: number): string {
  const uno = n === 1;
  switch (clave) {
    case 'vencen_pronto':
      return uno ? 'paquete por vencer' : 'paquetes por vencer';
    case 'sin_venir':
      return `sin venir ${sinVenirDias} días`;
    case 'solo_muestra':
      return uno ? 'muestra sin paquete' : 'muestras sin paquete';
    case 'nuevas':
      return uno ? 'alumna nueva' : 'alumnas nuevas';
  }
}

/** Un día de la semana de la coach: cuántas clases da en la mañana y en la tarde. */
export type DiaCoach = { dia: string; hoy: boolean; manana: number; tarde: number };

/** «Tu semana · 4 clases», en singular con una (segunda revisión, N7). */
export const tituloSemana = (dias: DiaCoach[]) =>
  `Tu semana · ${plural(dias.reduce((n, d) => n + d.manana + d.tarde, 0), 'clase', 'clases')}`;

const junta = (xs: string[]) => (xs.length < 2 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`);

/** «Das clase el lunes en la mañana y el jueves en la tarde.», como el dibujo. Sin clases, null (sale el vacío). */
export function fraseSemana(dias: DiaCoach[]): string | null {
  const partes = dias
    .filter((d) => d.manana || d.tarde)
    .map((d) => `el ${nombreDelDia(d.dia)} en la ${d.manana && d.tarde ? 'mañana y en la tarde' : d.manana ? 'mañana' : 'tarde'}`);
  return partes.length ? `Das clase ${junta(partes)}.` : null;
}
