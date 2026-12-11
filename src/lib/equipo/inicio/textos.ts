import type { ClaseEquipo } from '../dia';
import type { Filtro } from '../senas';
import { nombreDelDia } from './fechas';

/*
 * Frases y cuentas puras del Inicio. Sin lecturas de la base: las vistas de cliente (`vistas.ts`, «Intentar de nuevo»)
 * importan de aquí, y un archivo que lee la base arrastraría `node:fs` al navegador (segunda revisión, N1).
 */
export const plural = (n: number, una: string, varias: string) => `${n} ${n === 1 ? una : varias}`;

/** Hoy sin clases, en la frase de la foto y en «Las clases de hoy». A la coach se le habla de las suyas: puede que otras sí den. */
export const sinClasesHoy = (esCoach: boolean) => (esCoach ? 'Hoy no das clases.' : 'Hoy no hay clases.');

/**
 * A una clase le falta la lista: alguna de sus reservas sigue sin marcar, aunque el reloj ya la haya cerrado. Sin reservas, no.
 * Sale de la clase y no de quien mira: con ella sale «Pasa lista de las 9:00 AM», y «Las clases de hoy» aún no dice cuántas llegaron.
 */
export const faltaLista = (c: Pick<ClaseEquipo, 'lugares'>) => c.lugares.some((l) => l.reserva !== null && l.reserva.attendance === null);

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
