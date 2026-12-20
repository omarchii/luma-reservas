import type { ActionResult } from '@/lib/action-result';
import { sinTextoVisible } from '@/lib/validation';
import { NO_SE_GUARDO_SIN_RED } from '../inicio/hojas-textos';

/*
 * Lo que decide la hoja «Ya lo revisé» (T4; p16hoja, p16.js), sin pantalla: así se prueba sin navegador. La cuenta es la del
 * servidor (`yaLoRevise`: sin los espacios de las orillas, por letra y hasta 280).
 */

/** El tope de la nota: el de `yaLoRevise` (NOTA_MAX, src/lib/dinero/revisar.ts). Ese módulo es del servidor: no se importa aquí. */
export const NOTA_TOPE = 280;

export type Nota = { letras: number; sobra: number; vacia: boolean; pasada: boolean };

export function notaDe(texto: string): Nota {
  const letras = [...texto.trim()].length;
  const sobra = Math.max(0, letras - NOTA_TOPE);
  return { letras, sobra, vacia: sinTextoVisible(texto), pasada: sobra > 0 };
}

/** Bajo el campo, pasada del tope (el texto del dibujo, p16.js: «Te pasaste por 30 letras…»). */
export const noCabe = (sobra: number) => `Te pasaste por ${sobra} letras. Acórtala para guardar.`;

export type TrasGuardar =
  | { tipo: 'listo' }
  /** El error va solo en la hoja; con `quitar`, otra persona ya la revisó y la tarjeta sale de la lista. */
  | { tipo: 'error'; error: string; quitar: boolean }
  /** El servidor rechazó la nota (vacía o larga) aunque aquí cupiera: «Guardar» se apaga hasta que cambie (y, larga, sale el texto del dibujo). */
  | { tipo: 'nota' };

/** Qué hace la hoja con la respuesta de «Guardar». `r` null: no llegó respuesta. */
export function trasGuardar(r: ActionResult | null): TrasGuardar {
  if (!r) return { tipo: 'error', error: NO_SE_GUARDO_SIN_RED, quitar: false };
  if (r.ok) return { tipo: 'listo' };
  // NOTA_VACIA y NOTA_LARGA nunca se enseñan (revisión del plan, 4): vienen con el campo `nota`.
  if (r.field === 'nota') return { tipo: 'nota' };
  return { tipo: 'error', error: r.message, quitar: r.code === 'conflict' };
}
