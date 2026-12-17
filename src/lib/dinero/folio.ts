/**
 * El folio como se lee: el prefijo y el número con al menos 4 cifras («L-0042»; desde el 10000, «L-12345»). No reinicia
 * por año (spec §10). La migración del 3a lo arma igual en SQL; `lpad` corta, así que va con
 * `case when number < 10000 then lpad(number::text, 4, '0') else number::text end`.
 */
export function formatoFolio(prefix: string, number: number): string {
  if (!Number.isSafeInteger(number) || number < 1) throw new RangeError('El número de folio empieza en 1.');
  return `${prefix}${String(number).padStart(4, '0')}`;
}
