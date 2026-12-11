import { AsYouType, getCountries, getCountryCallingCode, parsePhoneNumberFromString, type CountryCode } from 'libphonenumber-js/min';

export type { CountryCode };

// Teléfono y WhatsApp del estudio: país + número, con un solo formato ("+52 998 407 8307"). Sin dependencias del
// servidor: lo usan el campo del panel y el esquema que valida al guardar.

export const HOME_COUNTRY: CountryCode = 'MX';
/** Arriba de la lista, antes del resto por orden alfabético. */
const FIRST: CountryCode[] = ['MX', 'US', 'CA'];
/** Cuántos países van arriba: ahí se pone la línea de separación (solo con la lista completa, sin buscar). */
export const FIRST_COUNT = FIRST.length;

/** Un número completo tiene hasta 15 dígitos con todo y lada de país (E.164). */
const MAX_DIGITS = 15;

export const digitsOf = (v: string) => v.replace(/\D/g, '');
export const callingCode = (country: CountryCode) => getCountryCallingCode(country);

/** ¿Varios países usan esta lada (como +1)? Solo entonces hace falta decir cuál es. */
export const sharesCode = (country: CountryCode) => getCountries().some((c) => c !== country && callingCode(c) === callingCode(country));

/** Cuántos dígitos se pueden escribir después de la lada. En México, los 10 de siempre. */
export const maxNational = (country: CountryCode) => (country === 'MX' ? 10 : MAX_DIGITS - callingCode(country).length);

/** "+52 998 407 8307" (o lo que se lleve escrito de él). Sin dígitos, vacío. */
export function joinPhone(country: CountryCode, national: string): string {
  const digits = digitsOf(national).slice(0, maxNational(country));
  return digits ? new AsYouType().input(`+${callingCode(country)}${digits}`) : '';
}

/**
 * Separa lo guardado en país y número. Sin "+", 10 dígitos son de México; con más, la lada de país va incluida
 * (así se guarda el WhatsApp). `prefer` desempata las ladas que comparten varios países (+1).
 */
export function splitPhone(value: string, prefer: CountryCode = HOME_COUNTRY): { country: CountryCode; national: string } {
  const digits = digitsOf(value);
  if (!digits) return { country: prefer, national: '' };
  if (!value.trim().startsWith('+') && digits.length <= 10) return { country: HOME_COUNTRY, national: digits };
  const typed = new AsYouType();
  typed.input(`+${digits}`);
  const code = typed.getCallingCode();
  if (!code) return { country: prefer, national: digits };
  const country = callingCode(prefer) === code ? prefer : (typed.getCountry() ?? getCountries().find((c) => callingCode(c) === code) ?? prefer);
  return { country, national: digits.slice(code.length) };
}

/** Lo que se ve en el campo después de la lada: "998 407 8307". */
export function formatNational(country: CountryCode, national: string): string {
  return joinPhone(country, national).slice(callingCode(country).length + 1).trim();
}

/** El número en su formato único, o null si está incompleto o no existe. */
export function normalizePhone(value: string): { display: string; digits: string } | null {
  const { country, national } = splitPhone(value);
  const p = parsePhoneNumberFromString(`+${callingCode(country)}${national}`);
  if (!p?.isPossible()) return null;
  return { display: p.formatInternational(), digits: p.number.slice(1) };
}

export type CountryOption = { code: CountryCode; name: string; calling: string };

/** Los países para elegir, con su nombre en español. */
export function countryOptions(): CountryOption[] {
  const names = new Intl.DisplayNames(['es-MX'], { type: 'region' });
  const all = getCountries().map((code) => ({ code, name: names.of(code) ?? code, calling: callingCode(code) }));
  const rest = all.filter((c) => !FIRST.includes(c.code)).sort((a, b) => a.name.localeCompare(b.name, 'es'));
  return [...FIRST.map((f) => all.find((c) => c.code === f)!), ...rest];
}

const plain = (v: string) => v.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

/** Busca en la lista sin acentos ni mayúsculas, por nombre o por lada («52», «+52»). Sin texto, la lista tal cual. */
export function filterCountries(options: CountryOption[], query: string): CountryOption[] {
  const q = plain(query).replace(/^\+/, '').trim();
  if (!q) return options;
  const isNumber = /^\d+$/.test(q);
  return options.filter((o) => (isNumber ? o.calling.startsWith(q) : plain(o.name).includes(q)));
}

/** El WhatsApp guardado (dígitos con lada) como se lee: "+52 998 407 8307". */
export function whatsappDisplay(digits: string): string {
  const { country, national } = splitPhone(digits);
  return joinPhone(country, national);
}

/**
 * Cómo se ve un teléfono guardado, para mostrarlo: los de México sin la lada ("998 214 5530") y los de otros
 * países con su lada ("+1 415 555 2671"). No cambia lo que está guardado. Si no se puede leer, se deja tal cual.
 */
export function displayPhone(value: string): string {
  if (!normalizePhone(value)) return value.trim();
  const { country, national } = splitPhone(value);
  return country === HOME_COUNTRY ? formatNational(country, national) : joinPhone(country, national);
}

/** El mismo teléfono, siempre con su lada ("+52 998 214 5530"). Si no se puede leer, se deja tal cual. */
export function phoneWithCode(value: string): string {
  return normalizePhone(value)?.display ?? value.trim();
}
