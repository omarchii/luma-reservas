import { errorKind, pgCode } from '@/lib/alumna/safe-log';
import { campo, esError } from './reglas';

/*
 * Lo único que sale de un error hacia el correo: su tipo, su código y su lugar en el código. Cada dato pasa solo si tiene
 * la forma exacta que se espera; lo demás se tira. Nunca el mensaje, los argumentos, un id ni la dirección que se pidió:
 * ahí van correos, nombres, celulares, lo de salud o lo que se iba a guardar.
 */

const TIPO = /^([A-Z][A-Za-z]{0,50})?(Error|Exception)$/;
/** Las clases de SQLSTATE de Postgres que usa la app: así «77500» (un código postal) no pasa por código. */
const SQLSTATE = /^(08|0A|21|22|23|24|25|26|28|2B|2D|3D|3F|40|42|44|53|54|55|57|58|P0|XX)[0-9A-Z]{3}$/;
/** De red o de Node: ECONNREFUSED, ERR_INVALID_ARG_TYPE, UND_ERR_CONNECT_TIMEOUT. */
const DE_NODE = /^(ECONN[A-Z]{3,9}|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|EPIPE|EHOSTUNREACH|ENETUNREACH|EADDRINUSE|ENOENT|EACCES|EMFILE|ENOSPC|(UND_)?ERR_[A-Z_]{3,40})$/;

/** Lo que deja `errorSummary` («DrizzleQueryError 23505») o `errorParaElRegistro` ({ error: … }), en palabras. */
function resumen(args: readonly unknown[]): string[] {
  for (const a of args) {
    const t = typeof a === 'string' ? a : campo(a, 'error');
    if (typeof t === 'string' && t.length <= 300) return t.split(' ');
  }
  return [];
}

/** El tipo del error que venga entre los argumentos (sin el texto fijo). «Error» si no se sabe. */
export function tipoDe(args: readonly unknown[]): string {
  const err = args.find(esError);
  if (!err) return resumen(args).find((p, i) => i === 0 && TIPO.test(p)) ?? 'Error';
  // La compilación recorta los nombres de clase, y el de Drizzle no trae `name`: se reconoce por lo que lleva.
  if (typeof campo(err, 'query') === 'string' && Array.isArray(campo(err, 'params'))) return 'DrizzleQueryError';
  try {
    const tipo = errorKind(err);
    return TIPO.test(tipo) ? tipo : 'Error';
  } catch {
    return 'Error';
  }
}

/** El código de Postgres, el de red o el estado HTTP (de 400 a 599). null si no trae. */
export function codigoDe(args: readonly unknown[]): string | null {
  const err = args.find(esError);
  if (!err) {
    const estado = args.find((a) => typeof a === 'number' && esHttp(a));
    return resumen(args).slice(1, 2).find((p) => SQLSTATE.test(p)) ?? (estado === undefined ? null : `HTTP ${String(estado)}`);
  }
  try {
    const pg = pgCode(err);
    if (pg && SQLSTATE.test(pg)) return pg;
  } catch {
    // Un `get` con trampas: sigue con lo demás.
  }
  let e: unknown = err;
  for (let i = 0; e && i < 4; i++) {
    const code = campo(e, 'code');
    if (typeof code === 'string' && DE_NODE.test(code)) return code;
    for (const clave of ['status', 'statusCode', 'http']) {
      const estado = campo(e, clave);
      if (esHttp(estado)) return `HTTP ${String(estado)}`;
    }
    e = campo(e, 'cause');
  }
  return null;
}
const esHttp = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 400 && n <= 599;

/** Un renglón de la pila: archivo (con «/»), renglón y columna. */
export type Marco = { archivo: string; renglon: number; columna: number };
const MARCOS = 20;

/**
 * Los renglones de la pila de un error, sin su mensaje: un mensaje de varios renglones (el de Drizzle trae los valores)
 * podría parecer pila.
 */
export function marcosDe(err: unknown): Marco[] {
  const pila = campo(err, 'stack');
  if (typeof pila !== 'string') return [];
  const mensaje = campo(err, 'message');
  const desde = typeof mensaje === 'string' && mensaje ? pila.indexOf(mensaje) : -1;
  const marcos: Marco[] = [];
  for (const linea of pila.slice(desde < 0 ? 0 : desde + (mensaje as string).length, 40_000 + Math.max(desde, 0)).split('\n')) {
    // Un renglón de pila no mide tanto, y uno enorme hecho a propósito haría lenta la expresión.
    if (linea.length > 1_000) continue;
    const m = /^\s+at (?:.*? \()?(?:async )?(.+?):(\d+):(\d+)\)?$/.exec(linea);
    if (!m) continue;
    marcos.push({ archivo: m[1]!.replace(/^file:\/\/\/?(?=[A-Za-z]:|\/)/, '').replaceAll('\\', '/'), renglon: Number(m[2]), columna: Number(m[3]) });
    if (marcos.length === MARCOS) break;
  }
  return marcos;
}

/** El patrón de la ruta («/panel/alumnas/[id]»). Una dirección con ids, un correo o parámetros no pasa. */
export function rutaSegura(ruta: unknown): string | null {
  if (typeof ruta !== 'string' || ruta.length > 200 || !/^\/[\w\-./()[\]@]*$/.test(ruta)) return null;
  return ruta.split('/').some((p) => /\d{4,}/.test(p) || /.@/.test(p) || /^[0-9a-f]{8}-/i.test(p)) ? null : ruta;
}
