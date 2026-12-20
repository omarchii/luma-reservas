/*
 * Lo que se puede escribir en el registro del servidor de un error de la alumna. Un error de Drizzle trae en su
 * mensaje (y en su pila) la consulta con sus valores: sus datos, lo de salud o el token de su sesión. De él solo
 * se anotan el tipo y el código de Postgres. De Better Auth y de Google, además, su estado y sus códigos: lo
 * justo para saber qué falló (por ejemplo en «Continuar con Google»). Nunca un mensaje ni otro campo, salvo la
 * descripción corta de OAuth que acompaña a su código de error.
 */

/** El tipo de error sin su mensaje: «DrizzleQueryError» y no «Error». */
export function errorKind(err: unknown): string {
  if (!(err instanceof Error)) return typeof err;
  return err.name !== 'Error' ? err.name : err.constructor.name;
}

/** El código de Postgres ("23505"), también si viene envuelto en `cause`. No trae datos de la alumna. */
export function pgCode(err: unknown): string | undefined {
  let e: unknown = err;
  for (let i = 0; e && i < 4; i++) {
    const code = (e as { code?: unknown }).code;
    if (typeof code === 'string' && /^[0-9A-Z]{5}$/.test(code)) return code;
    e = (e as { cause?: unknown }).cause;
  }
  return undefined;
}

const field = (o: unknown, key: string): unknown => (o && typeof o === 'object' ? (o as Record<string, unknown>)[key] : undefined);
/** Solo si tiene la forma esperada: así no pasa un dato de la alumna que viniera en su lugar. */
const shaped = (v: unknown, re: RegExp) => (typeof v === 'string' && re.test(v) ? v : undefined);

/** El estado HTTP: «UNAUTHORIZED» (Better Auth) o 400 (la respuesta de Google). */
function httpStatus(err: unknown): string | undefined {
  const s = field(err, 'status');
  if (typeof s === 'number') return Number.isInteger(s) && s >= 100 && s <= 599 ? String(s) : undefined;
  return shaped(s, /^[A-Z_]{2,40}$/);
}

/** El error de OAuth («invalid_grant») y su descripción, del objeto o de su `body`. */
function oauthError(err: unknown): string[] {
  for (const o of [err, field(err, 'body')]) {
    // Solo minúsculas y «_», como los códigos de la RFC 6749: con mayúsculas o números podría ser un nombre o un celular.
    const error = shaped(field(o, 'error'), /^[a-z_]{1,64}$/);
    if (!error) continue;
    // La descripción solo junto a un error de OAuth (RFC 6749, 5.2): en ASCII visible, sin comillas ni «\», corta y
    // sin un correo dentro. Sola podría ser cualquier texto.
    const description = shaped(field(o, 'error_description'), /^[\x20\x21\x23-\x3F\x41-\x5B\x5D-\x7E]{1,200}$/);
    return description ? [error, JSON.stringify(description)] : [error];
  }
  return [];
}

/**
 * «DrizzleQueryError 23505», «APIError UNAUTHORIZED FAILED_TO_GET_SESSION» u «object 400 invalid_grant "…"»: el tipo
 * de error, el código de Postgres, el estado, el código de Better Auth (`body.code`) y el error de OAuth, si los hay.
 */
export const errorSummary = (err: unknown) =>
  [errorKind(err), pgCode(err), httpStatus(err), shaped(field(field(err, 'body'), 'code'), /^[A-Z0-9_]{1,64}$/), ...oauthError(err)]
    .filter(Boolean)
    .join(' ');

/** Un correo dentro de un texto. */
const CORREO_EN_TEXTO = /[^\s@"'<>()[\],;:«»]+@[^\s@"'<>()[\],;:«»]+/g;

/**
 * El texto de un aviso (el de Better Auth, por ejemplo), sin lo que pueda traer datos de la alumna (spec, §12): el mensaje
 * de una consulta fallida («Failed query: … params: …») no pasa; de los de Postgres se quitan los valores entre comillas
 * («invalid input syntax for type uuid: "…"») y los de una llave («Key (email)=(…)»); y nunca un correo ni un código de 6
 * números.
 */
export function mensajeSeguro(message: string): string {
  if (/failed query|params:/i.test(message)) return 'error de la base (sin el detalle)';
  return message
    .replace(CORREO_EN_TEXTO, '[correo]')
    .replace(/"[^"]*"/g, '"…"')
    .replace(/«[^»]*»/g, '«…»')
    .replace(/\)=\([^)]*\)/g, ')=(…)')
    .replace(/(?<!\d)\d{6}(?!\d)/g, '[código]');
}
