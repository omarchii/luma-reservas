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

/** Lo que queda al pegar `pasted` sobre la selección [start, end), sin pasar de `max`. */
export function applyPaste(value: string, pasted: string, start: number, end: number, max: number) {
  const next = value.slice(0, start) + pasted + value.slice(end);
  if (next.length <= max) return { value: next, trimmed: false };
  return { value: next.slice(0, max), trimmed: true };
}

export function counterTone(length: number, max: number): 'normal' | 'near' | 'full' {
  if (length >= max) return 'full';
  if (length >= Math.floor(max * 0.9)) return 'near';
  return 'normal';
}
