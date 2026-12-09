import { digitsOf, joinPhone, splitPhone, type CountryCode } from '@/lib/phone';

/** La posición en `shown` que deja `digits` dígitos antes del cursor (al acomodar espacios el cursor no salta). */
export function caretPosition(shown: string, digits: number): number {
  let pos = 0;
  for (let seen = 0; pos < shown.length && seen < digits; pos++) if (/\d/.test(shown[pos])) seen++;
  return pos;
}

/**
 * Qué hacer con lo que se escribió en el número. Si empieza con «+», pegaron el número completo: la lada pasa a
 * su lugar (`country`) y el cursor no se acomoda. Si no, se guarda con el país de ahora y se recuerdan los dígitos
 * que había antes del cursor.
 */
export function phoneTyped(raw: string, selectionStart: number | null, country: CountryCode): { value: string; country?: CountryCode; caretDigits: number | null } {
  if (raw.trim().startsWith('+')) {
    const pasted = splitPhone(raw, country);
    return { value: joinPhone(pasted.country, pasted.national), country: pasted.country, caretDigits: null };
  }
  return { value: joinPhone(country, raw), caretDigits: digitsOf(raw.slice(0, selectionStart ?? raw.length)).length };
}
