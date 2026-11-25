/**
 * Largo máximo, en letras visibles (grafemas: una "ñ" o un emoji cuentan como una), de cada texto que se ve en la web. Salen del diseño actual de
 * lumapilates.mx (ver la spec, "Límites de texto"). Si cambia el diseño, se cambia aquí y nada más.
 * Este archivo no importa zod: lo usan también los formularios en el navegador.
 */
export const TEXT_LIMITS = {
  teamName: 28,
  // El rol ya no se escribe a mano: sale de "Qué es en LÜMA" (TEAM_ROLES). Se queda por las pruebas de límites.
  teamRole: 20,
  certification: 40,
  bio: 180,
  alt: 120,
  address: 90,
  addressCity: 40,
  addressState: 40,
  // El horario ya no se escribe a mano: aquí caben los textos más largos que arma hours.ts.
  hoursLine: 40,
  hoursDays: 32,
  rejectReason: 300,
} as const;
export type LimitKey = keyof typeof TEXT_LIMITS;

/**
 * Las letras que se ven (grafemas): "ñ", "é" o un emoji cuentan como una. Así cuentan el panel
 * (contador del campo) y el servidor (limitedText), para que nunca digan cosas distintas.
 */
const segmenter = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter('es', { granularity: 'grapheme' }) : null;

export function graphemes(text: string): string[] {
  // Sin Intl.Segmenter (navegador muy viejo) se cuenta por caracteres Unicode: casi siempre da lo mismo.
  return segmenter ? Array.from(segmenter.segment(text), (s) => s.segment) : Array.from(text);
}

export function letterCount(text: string): number {
  return graphemes(text).length;
}
