import type { FreezeReason } from '@/lib/booking/freeze';
import { addDays, dayMonth, daysBetween, weekdayOf } from '@/lib/booking/time';
import type { PaqueteCongelable } from './congelar';
import { DIAS } from './fechas';
import { MOTIVOS, OTRO_TEXTO, diaMesLargo, regresanTexto, topePausaTexto, vencePausaTexto } from './mis-clases-textos';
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

/**
 * ¿Se ve apagado (y al tocarlo sacude)? Antes de elegir el primero, después del vencimiento; con el primero, más allá del
 * tope. Un día del rango ya elegido nunca: el último puede caer después del vencimiento (lectura 17) y es suyo (casos de
 * Fable del 2d, 2026-12-05).
 */
export function apagado(d: string, sel: Seleccion, lim: Limites): boolean {
  if (sel && sel.to !== null && sel.from <= d && d <= sel.to) return false;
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
 * Hasta dónde llega el calendario: el vencimiento (el primer día puede ser hasta ese) o, si ya eligió un primer día y su
 * tope cae después, el tope. Nunca depende del último día elegido: tocar un día solo puede sumar semanas o meses, nunca
 * quitarlos (la pantalla no brinca).
 */
function hasta(sel: Seleccion, lim: Limites): string {
  const tope = sel ? ultimoDiaPosible(sel.from, lim.diasQuedan) : lim.expiresOn;
  return tope > lim.expiresOn ? tope : lim.expiresOn;
}

/** Celular: desde el lunes de esta semana, seis semanas como mínimo y las que hagan falta para llegar al vencimiento o al tope. */
export function diasCelular(sel: Seleccion, lim: Limites): string[] {
  const inicio = addDays(lim.today, -weekdayOf(lim.today));
  const semanas = Math.max(6, Math.ceil((daysBetween(inicio, hasta(sel, lim)) + 1) / 7));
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
 * Computadora: del mes de hoy al del vencimiento o, si ya eligió un primer día y su tope cae después, al del tope (con un
 * primer día al final del mes siguiente, salen tres). Elegir un día nunca quita un mes.
 */
export function mesesComputadora(sel: Seleccion, lim: Limites): string[] {
  const ultimo = mes(hasta(sel, lim));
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

/** El mismo día un mes antes o después; si ese mes es más corto, su último día. */
function otroMes(d: string, n: 1 | -1): string {
  const [y, mo] = d.split('-').map(Number);
  const total = y * 12 + (mo - 1) + n;
  const m = `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
  const ultimo = ultimoDelMes(m);
  return `${m}-${d.slice(8)}` > ultimo ? ultimo : `${m}-${d.slice(8)}`;
}

/**
 * La rejilla del calendario (A7 del C8; ARIA APG, Date Picker): a qué día lleva una tecla desde `d`. Las flechas, un día a
 * los lados y una semana arriba y abajo; Inicio y Fin, el lunes y el domingo de su semana; Re Pág y Av Pág, un mes. A los
 * días que ya pasaron no se va: Inicio y Re Pág se quedan en hoy y las flechas no se mueven (null). Otra tecla, null.
 */
export function diaPorTecla(d: string, tecla: string, today: string): string | null {
  const destino: Record<string, () => string> = {
    ArrowRight: () => addDays(d, 1),
    ArrowLeft: () => addDays(d, -1),
    ArrowDown: () => addDays(d, 7),
    ArrowUp: () => addDays(d, -7),
    Home: () => addDays(d, -weekdayOf(d)),
    End: () => addDays(d, 6 - weekdayOf(d)),
    PageDown: () => otroMes(d, 1),
    PageUp: () => otroMes(d, -1),
  };
  const a = destino[tecla]?.();
  if (!a) return null;
  if (a >= today) return a;
  return tecla === 'Home' || tecla === 'PageUp' ? today : null;
}

/**
 * El único día de la rejilla que entra con Tab (`tabindex` itinerante): el último que tuvo el foco, si sigue y no pasó;
 * si no, el primer día elegido; si no, hoy; y si hoy no está (otro mes), el primero que no pasó.
 */
export function diaConTab(dias: string[], sel: Seleccion, lim: Limites, foco: string | null): string {
  const vale = (d: string | null | undefined): d is string => !!d && d >= lim.today && dias.includes(d);
  if (vale(foco)) return foco;
  if (vale(sel?.from)) return sel.from;
  if (vale(lim.today)) return lim.today;
  return dias.find((d) => d >= lim.today) ?? dias[0];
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

/**
 * Lo que Congelar recuerda mientras no se manda (D1 de la comparación del 2e-avisos): si toca la campana a medio
 * formulario y regresa con la ✕, siguen el motivo, la nota y los días. Uno solo, del paquete que estaba pidiendo.
 */
/** Dónde se guarda, en `sessionStorage`. Al cerrar sesión se borra (`use-sign-out.ts`): la nota puede ser de salud. */
export const BORRADOR_PAUSA = 'luma-pausa-borrador';

export type BorradorPausa = { paquete: string; motivo: FreezeReason | null; nota: string; sel: Seleccion };

/**
 * El borrador guardado (`raw`, ya leído del JSON), si es de este paquete y sigue valiendo; si no, `null`. Los días se
 * vuelven a tocar con `tocarDia`: si ya no se pueden (pasó el día, cambió el vencimiento o el tope), se queda sin días,
 * o solo con el primero si el último es el que ya no cabe.
 */
export function recuperarBorrador(raw: unknown, paquete: string, lim: Limites): Omit<BorradorPausa, 'paquete'> | null {
  if (!raw || typeof raw !== 'object') return null;
  const b = raw as Record<string, unknown>;
  if (b.paquete !== paquete) return null;
  const motivo = MOTIVOS.find((m) => m.value === b.motivo)?.value ?? null;
  const nota = typeof b.nota === 'string' ? b.nota.slice(0, OTRO_TEXTO.max) : '';
  let sel: Seleccion = null;
  const s = b.sel as Record<string, unknown> | null | undefined;
  if (s && typeof s.from === 'string' && s.from >= lim.today) {
    const primero = tocarDia(null, s.from, lim);
    if (!primero.alerta && primero.sel) {
      sel = primero.sel;
      if (typeof s.to === 'string') {
        const ultimo = tocarDia(sel, s.to, lim);
        if (!ultimo.alerta && ultimo.sel?.to === s.to) sel = ultimo.sel;
      }
    }
  }
  if (!motivo && !nota && !sel) return null;
  return { motivo, nota, sel };
}
