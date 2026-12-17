/** Cómo enseña el recibo el IVA (spec §10, M2): «Incluye IVA $…», subtotal + IVA + total, o nada. El precio no cambia. */
export const MODOS_IVA = ['incluido', 'desglosado', 'no_mostrar'] as const;
export type ModoIva = (typeof MODOS_IVA)[number];

/**
 * El IVA que lleva dentro un total (spec §10): base = total × 100 ÷ (100 + tasa), al centavo con la mitad hacia arriba;
 * IVA = total − base. Todo en enteros: base = ⌊(200·total + d) ÷ 2d⌋ con d = 100 + tasa. La migración del 3a (A3) arma los
 * recibos copiados del 2 con la misma cuenta en SQL, `(200 * total + d) / (2 * d)`, y su prueba lo compara con esta.
 */
export function ivaDe(totalCents: number, tasa: number): { baseCents: number; ivaCents: number } {
  if (!Number.isSafeInteger(totalCents) || totalCents < 0 || !Number.isSafeInteger(200 * totalCents + 400)) {
    throw new RangeError('El total va en centavos enteros, desde 0.');
  }
  if (!Number.isInteger(tasa) || tasa < 0 || tasa > 100) throw new RangeError('La tasa de IVA va de 0 a 100, entera.');
  const d = 100 + tasa;
  const n = 200 * totalCents + d;
  const baseCents = (n - (n % (2 * d))) / (2 * d);
  return { baseCents, ivaCents: totalCents - baseCents };
}
