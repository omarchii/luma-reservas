import type { FreezeReason } from '@/lib/booking/freeze';
import { addDays, dayMonth, daysBetween, weekdayOf } from '@/lib/booking/time';
import type { PaqueteCongelable } from './congelar';
import { DIAS } from './fechas';
import { diaMesLargo, regresanTexto, topePausaTexto, vencePausaTexto } from './mis-clases-textos';
import { pausaPreview, ultimoDiaPosible } from './pausa';

/*
 * Congela tu paquete (H14): el calendario, el resumen vivo y lo que enseña la página. Puro: corre en el navegador
 * con lo que da `loadCongelar`. Al mandar, el servidor revisa todo otra vez (`requestFreeze`).
 */

export type Seleccion = { from: string; to: string | null } | null;
export type Alerta = 'tope' | 'vence' | null;
/** Hoy (de Cancún, del servidor), el vencimiento del paquete y los días de pausa que le quedan. */
export type Limites = { today: string; expiresOn: string; diasQuedan: number };

const numero = (date: string) => Number(date.slice(8));
const diaYNumero = (date: string) => `${DIAS[weekdayOf(date)]} ${numero(date)}`;
const mes = (date: string) => date.slice(0, 7);

/** "2026-12-02" → "miércoles 2 de diciembre". */
export function diaLargo(date: string): string {
  return `${DIAS[weekdayOf(date)]} ${diaMesLargo(date)}`;
}

/** «del miércoles 2 al martes 8 de diciembre»; «el miércoles 2 de diciembre» si es un día. */
export function rangoTexto(from: string, to: string): string {
  if (from === to) return `el ${diaLargo(from)}`;
  return mes(from) === mes(to) ? `del ${diaYNumero(from)} al ${diaLargo(to)}` : `del ${diaLargo(from)} al ${diaLargo(to)}`;
}

/** «del 10 al 16 de noviembre». */
export function rangoCorto(from: string, to: string): string {
  return mes(from) === mes(to) ? `del ${numero(from)} al ${diaMesLargo(to)}` : `del ${diaMesLargo(from)} al ${diaMesLargo(to)}`;
}

export const mayuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** «Te quedan 6 clases · vence el 30 dic» (con el título). */
export function paqueteLinea({ classes, quedan, expiresOn }: Pick<PaqueteCongelable, 'classes' | 'quedan' | 'expiresOn'>): string {
  const saldo = classes === null ? 'Ilimitado' : quedan === 1 ? 'Te queda 1 clase' : `Te quedan ${quedan} clases`;
  return `${saldo} · vence el ${dayMonth(expiresOn)}`;
}

/** ¿Se ve apagado (y al tocarlo sacude)? Antes de elegir el primero, después del vencimiento; con el primero, más allá del tope. */
export function apagado(d: string, sel: Seleccion, lim: Limites): boolean {
  if (sel && sel.to === null && d >= sel.from) return d > ultimoDiaPosible(sel.from, lim.diasQuedan);
  return d > lim.expiresOn;
}

/** Tocar un día: el primero, el último, o un aviso (y no cambia nada). El primero puede ser hasta el vencimiento; el último, después (lectura 17). */
export function tocarDia(sel: Seleccion, d: string, lim: Limites): { sel: Seleccion; alerta: Alerta } {
  if (d < lim.today) return { sel, alerta: null };
  if (sel && sel.to === null && d >= sel.from) {
    return d > ultimoDiaPosible(sel.from, lim.diasQuedan) ? { sel, alerta: 'tope' } : { sel: { from: sel.from, to: d }, alerta: null };
  }
  if (d > lim.expiresOn) return { sel, alerta: 'vence' };
  return { sel: { from: d, to: null }, alerta: null };
}

/** El aviso al tocar un día que no se puede. Los textos son los de la tarea 24 (`mis-clases-textos.ts`). */
export function alertaTexto(alerta: Alerta, sel: Seleccion, lim: Limites): string | null {
  if (alerta === 'tope' && sel) return topePausaTexto(sel.from, lim.diasQuedan);
  if (alerta === 'vence') return vencePausaTexto(lim.expiresOn);
  return null;
}

/**
 * Hasta dónde tiene que llegar el calendario para que se vea todo lo que se puede elegir. Sin primer día: el
 * vencimiento (el primer día puede ser hasta ese). Con primer día: el último que eligió o, si falta, el último posible
 * (el tope); en celular, además, nunca antes del vencimiento (`conVence`), para que no cambie de tamaño al tocar.
 */
function hasta(sel: Seleccion, lim: Limites, conVence: boolean): string {
  if (!sel) return lim.expiresOn;
  const fin = sel.to ?? ultimoDiaPosible(sel.from, lim.diasQuedan);
  return conVence && lim.expiresOn > fin ? lim.expiresOn : fin;
}

/** Celular: desde el lunes de esta semana, seis semanas como mínimo y las que hagan falta para llegar al vencimiento o al tope. */
export function diasCelular(sel: Seleccion, lim: Limites): string[] {
  const inicio = addDays(lim.today, -weekdayOf(lim.today));
  const semanas = Math.max(6, Math.ceil((daysBetween(inicio, hasta(sel, lim, true)) + 1) / 7));
  return Array.from({ length: semanas * 7 }, (_, i) => addDays(inicio, i));
}

/** «30 nov – 10 ene», arriba del calendario de celular. */
export function rangoCalendario(dias: string[]): string {
  return `${dayMonth(dias[0])} – ${dayMonth(dias[dias.length - 1])}`;
}

const siguienteMes = (m: string) => {
  const [y, mo] = m.split('-').map(Number);
  return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, '0')}`;
};
const ultimoDelMes = (m: string) => addDays(`${siguienteMes(m)}-01`, -1);

/**
 * Computadora: el mes de hoy y los siguientes solo si la pausa puede llegar a ellos. Sin primer día, hasta el mes en
 * que vence el paquete (ahí todavía puede empezar). Con primer día, hasta el mes del último que eligió o, si falta, del
 * último posible (el tope): con un primer día al final del mes siguiente, salen tres.
 */
export function mesesComputadora(sel: Seleccion, lim: Limites): string[] {
  const ultimo = mes(hasta(sel, lim, false));
  const meses = [mes(lim.today)];
  while (meses.at(-1)! < ultimo) meses.push(siguienteMes(meses.at(-1)!));
  return meses;
}

/** Las celdas de un mes: cuántas van vacías antes del día 1 (lunes primero) y sus días. */
export function celdasMes(m: string): { blancos: number; dias: string[] } {
  const primero = `${m}-01`;
  const n = numero(ultimoDelMes(m));
  return { blancos: weekdayOf(primero), dias: Array.from({ length: n }, (_, i) => addDays(primero, i)) };
}

export type Resumen =
  | { paso: 'fechas' }
  | { paso: 'ultimo'; desde: string }
  | { paso: 'listo'; dias: number; maximo: boolean; rango: string; venceria: string; regresan: string | null }
  | { paso: 'problema'; texto: string };

/** El resumen vivo («Tu solicitud»): cuántos días, cuándo vencería y qué clases regresan. */
export function resumenPausa(p: PaqueteCongelable, sel: Seleccion, today: string, pausaDiasMax: number): Resumen {
  if (!sel) return { paso: 'fechas' };
  if (sel.to === null) return { paso: 'ultimo', desde: diaLargo(sel.from) };
  const pv = pausaPreview(
    { pkg: p, from: sel.from, to: sel.to, today, usedDays: p.diasUsados, hasOpen: false, reservas: p.reservas, usada: p.usada, enFila: p.enFila },
    { pausaDiasMax },
  );
  if (!pv.ok) return { paso: 'problema', texto: pv.problema };
  return {
    paso: 'listo',
    dias: pv.dias,
    maximo: pv.dias === pausaDiasMax,
    rango: rangoTexto(sel.from, sel.to),
    venceria: diaMesLargo(pv.venceria),
    regresan: regresanTexto(pv.regresan, today),
  };
}

/** Lo que dice debajo del botón apagado; null si ya se puede enviar. */
export function faltaTexto(motivo: FreezeReason | null, nota: string, sel: Seleccion, res: Resumen): string | null {
  if (!motivo) return 'Elige un motivo';
  if (!sel) return 'Elige las fechas';
  if (sel.to === null) return 'Elige el último día';
  if (motivo === 'otro' && !nota.trim()) return 'Cuéntanos el motivo';
  if (res.paso === 'problema') return 'Elige otras fechas';
  return null;
}

export type EstadoCongelar = 'sinpaq' | 'revision' | 'pausa' | 'usada' | 'no' | 'fila' | 'pedir';

/** Qué enseña la página para ese paquete. */
export function estadoCongelar(p: PaqueteCongelable | null, today: string): EstadoCongelar {
  if (!p) return 'sinpaq';
  if (p.pausa?.estado === 'revision') return 'revision';
  if (p.pausa?.estado === 'pausa') return 'pausa';
  if (p.pausa?.estado === 'usada') return 'usada';
  if (p.pausa?.estado === 'no') return 'no';
  if (p.startsOn > today) return 'fila';
  return 'pedir';
}
