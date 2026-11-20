/**
 * Largo máximo, en caracteres, de cada texto que se ve en la web. Salen del diseño actual de
 * lumapilates.mx (ver la spec, "Límites de texto"). Si cambia el diseño, se cambia aquí y nada más.
 * Este archivo no importa zod: lo usan también los formularios en el navegador.
 */
export const TEXT_LIMITS = {
  teamName: 28,
  teamRole: 20,
  certification: 40,
  bio: 180,
  alt: 120,
  address: 90,
  hoursLine: 32,
  hoursDays: 20,
  phone: 20,
  rejectReason: 300,
} as const;
export type LimitKey = keyof typeof TEXT_LIMITS;

/**
 * Las letras que se ven (grafemas): "ñ", "é" o un emoji cuentan como una. Así cuentan el panel
 * (contador del campo) y el servidor (limitedText), para que nunca digan cosas distintas.
 */
export function graphemes(text: string): string[] {
  return Array.from(new Intl.Segmenter('es', { granularity: 'grapheme' }).segment(text), (s) => s.segment);
}

export function letterCount(text: string): number {
  return graphemes(text).length;
}

/**
 * Lo que queda al pegar `pasted` sobre la selección [start, end), sin pasar de `max`.
 * Solo se recorta lo pegado: el texto que ya estaba nunca se borra (aunque ya pase del límite),
 * y nunca se parte un emoji a la mitad.
 */
export function applyPaste(value: string, pasted: string, start: number, end: number, max: number) {
  const before = value.slice(0, start);
  const after = value.slice(end);
  const room = max - (before.length + after.length);
  if (pasted.length <= room) return { value: before + pasted + after, trimmed: false };
  let keep = Math.max(0, room);
  const last = pasted.charCodeAt(keep - 1);
  if (keep > 0 && last >= 0xd800 && last <= 0xdbff) keep -= 1;
  return { value: before + pasted.slice(0, keep) + after, trimmed: true };
}

export function counterTone(length: number, max: number): 'normal' | 'near' | 'full' {
  if (length >= max) return 'full';
  if (length >= Math.floor(max * 0.9)) return 'near';
  return 'normal';
}
