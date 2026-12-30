/*
 * Qué avisa por correo de lo que el servidor anota con `console.error`, y qué no. La primera regla que cuadra manda; un
 * prefijo entre corchetes que nadie apuntó aquí también avisa (de una falla nueva es mejor enterarse), y un texto suelto
 * que no está en la lista, no. El texto solo se usa para reconocer de qué se trata: nunca va en el correo.
 */

/** ¿Es un error? Sin `instanceof` solo: el de otro contexto (el empaquetado de Next) no lo pasaría. */
export const esError = (v: unknown): v is Error => v instanceof Error || Object.prototype.toString.call(v) === '[object Error]';

/** Un campo de un error, sin que un `get` con trampas tumbe nada. */
export function campo(v: unknown, clave: string): unknown {
  try {
    return v !== null && typeof v === 'object' ? (v as Record<string, unknown>)[clave] : undefined;
  } catch {
    return undefined;
  }
}

/** De qué módulo es una falla y cómo se trata. */
export type Clase = {
  modulo: string;
  /** Puede usar los correos reservados del día (`cuenta.ts`). */
  importante: boolean;
  /** Cualquiera de fuera la puede provocar. */
  ajena?: boolean;
  /** Solo cuenta si llegan tantas en ese tiempo. */
  tras?: { clave: string; veces: number; en: number };
};
type Regla = { texto: RegExp; modulo: string; si?: (args: readonly unknown[]) => boolean };
/** El cobro, las ventas del panel, entrar, los relojes, la base y lo que nadie atrapó: un día de ruido de lo demás no los calla. */
const IMPORTANTES = new Set(['pagos', 'compra', 'recibos', 'conekta', 'ventas del panel', 'correo', 'alumna-auth', 'reloj', 'db', 'servidor']);
const clase = (modulo: string): Clase => ({ modulo, importante: IMPORTANTES.has(modulo) });
export const DEL_SERVIDOR: Clase = clase('servidor');
/**
 * La ruta de los avisos de la pasarela es pública: cualquiera puede mandarle una firma inventada. Varias seguidas sí pueden
 * ser una llave mal puesta, y se avisa sin gastar los correos de lo demás.
 */
const FIRMA_MALA = /^\[pagos\] llegó un aviso con firma que no vale/;
const DE_FIRMA: Clase = { modulo: 'firma de los avisos de pago', importante: false, ajena: true, tras: { clave: 'firma', veces: 5, en: 10 * 60_000 } };

/** Los resúmenes que acompañan al texto (`errorSummary`), en una línea. */
const resumenes = (args: readonly unknown[]) => args.slice(1).filter((a) => typeof a === 'string').join(' ').slice(0, 600);
/**
 * El registro de Better Auth de la alumna mezcla lo suyo (contraseña mal, canceló con Google, un código ya usado) con lo
 * nuestro: la base, o Google que no acepta nuestras llaves. Solo lo segundo.
 */
function fallaAlEntrar(args: readonly unknown[]): boolean {
  const t = String(args[0]).slice('[alumna-auth] '.length);
  const r = resumenes(args);
  if (/^(falló una petición|una ruta respondió con error)/.test(t)) return true;
  if (/^(Better auth was unable to query your database|Unable to create OAuth user|Failed to create (verification|session|user)|Unable to get user info|INTERNAL_SERVER_ERROR)/.test(t)) return true;
  if (/^Unable to link account(?! - )/.test(t)) return true;
  // Sin `invalid_grant` (código viejo o ya usado) ni `invalid_request`: queda la llave vencida, la dirección mal o Google caído.
  if (t.startsWith('Failed to validate authorization code')) return !/\b(invalid_grant|invalid_request|access_denied)\b/.test(r);
  // Lo demás, si trae un código de la base (los 22 son un dato mal escrito).
  return /(^| )(08|23|25|26|28|3D|3F|40|42|53|54|55|57|58|XX)[0-9A-Z]{3}( |$)/.test(r) || /\b(invalid_client|unauthorized_client|redirect_uri_mismatch)\b/.test(r);
}

const conFallaDelServidor = (args: readonly unknown[]) => args.some((a) => esError(a) && !esAjeno(a));

/** No avisan: cosas de la persona, de un solo aparato, de lo que se ve bien aunque falle, o que ya se dicen en el panel. */
const CALLADOS: Regla[] = [
  // El push de un aparato: solo importa si el servicio rechaza nuestras llaves (entonces no le llega a nadie).
  { texto: /^\[avisos\] el servicio de push no aceptó/, modulo: 'avisos', si: (args) => !args.some((a) => a === 401 || a === 403) },
  { texto: /^\[avisos\] no se pudo mandar a un aparato/, modulo: 'avisos' },
  { texto: /^\[alumna-auth\] /, modulo: 'alumna-auth', si: (args) => !fallaAlEntrar(args) },
  // La original se guarda después de abrir bien la foto: si falla, es del servidor. (R2 caído sale en «No se pudo subir una foto».)
  { texto: /^\[fotos\] (?!no se pudo guardar la original)/, modulo: 'fotos' },
  // Un ícono o un texto que toma su valor de arranque, y lo que se vuelve a intentar solo.
  { texto: /^\[(ícono|textos legales|equipo|mi cuenta|entrar)\]/, modulo: '' },
  // Publicar la página: el panel ya enseña si no salió, y se reintenta.
  { texto: /^\[(publicar|web)\]/, modulo: '' },
  // El servidor se apaga enseguida (Railway deja el despliegue en rojo), y lo de este módulo haría un ciclo.
  { texto: /^\[(arranque|alertas)\]/, modulo: '' },
];

/** Avisan aunque no lleven corchetes. */
const SUELTOS: Regla[] = [
  { texto: /^Error en una acción de venta/, modulo: 'ventas del panel' },
  { texto: /^Error en una acción/, modulo: 'acciones del panel' },
  { texto: /^No se pudo (subir|acomodar) una foto/, modulo: 'fotos' },
  { texto: /^No se pudo (mandar la invitación|borrar un enlace que no salió)/, modulo: 'correo' },
  { texto: /^No se pudo leer quién no se ha enterado/, modulo: 'inicio del panel' },
  { texto: /^El ajuste "/, modulo: 'ajustes' },
  // Better Auth del panel anota igual una contraseña mal: solo cuenta si trae un error que no es de la persona.
  { texto: /\[Better Auth\]:|^# SERVER_ERROR/, modulo: 'entrada al panel', si: conFallaDelServidor },
  // De Next: un error que nadie atrapó («⨯ unhandledRejection:») o el servidor que no pudo armarse.
  { texto: /^⨯|^Failed to prepare server|^Uncaught: middleware/, modulo: 'servidor', si: conFallaDelServidor },
];

/** Los módulos con corchetes, con el nombre que va en el correo. */
const MODULOS = new Set(['pagos', 'compra', 'recibos', 'dinero', 'conekta', 'reservas', 'reloj', 'correo', 'avisos', 'limpieza', 'db', 'salud', 'alumna', 'alumna-auth', 'permisos', 'puerta', 'manifiesto', 'proxy', 'fotos', 'reportes']);

/** Colores de la terminal (los de Next en «⨯»). */
const COLORES = /\x1b\[[0-9;]*m/g;

/** El módulo de lo que se anotó, y su error si lo trae. null si no avisa. */
export function clasificar(args: readonly unknown[]): (Clase & { error: unknown }) | null {
  const primero = args[0];
  // Un error solo: lo anota Next justo antes de `onRequestError`, o una acción de la alumna que falló.
  if (esError(primero)) return esAjeno(primero) ? null : { ...DEL_SERVIDOR, error: primero };
  if (typeof primero !== 'string') return null;
  const texto = primero.slice(0, 300).replace(COLORES, '').trimStart();
  const error = args.find(esError);
  if (CALLADOS.some((r) => r.texto.test(texto) && (r.si?.(args) ?? true))) return null;
  if (FIRMA_MALA.test(texto)) return { ...DE_FIRMA, error: undefined };
  const suelto = SUELTOS.find((r) => r.texto.test(texto));
  if (suelto) return (suelto.si?.(args) ?? true) ? { ...clase(suelto.modulo), error } : null;
  const prefijo = /^\[([^\]\n]{1,40})\]/.exec(texto)?.[1];
  if (prefijo === undefined) return null;
  return { ...clase(MODULOS.has(prefijo) ? prefijo : 'otro'), error };
}

/** Lo que Next usa por dentro (redirect, notFound, página dinámica): no son fallas. */
const DIGEST_DE_NEXT = /^(NEXT_|DYNAMIC_SERVER_USAGE|BAILOUT_TO_CLIENT_SIDE_RENDERING|HANGING_PROMISE)/;
/** Una pestaña de antes del despliegue, o alguien de fuera que manda un formulario inventado. */
const MENSAJE_AJENO = /^(Failed to find Server Action|The Server Reference ID did not match|Invalid Server Actions request)/;
/** `AlumnaSessionError` se lanza justo después de anotar la falla con «[alumna]»: contaría doble. */
const NOMBRE_AJENO = /^(AbortError|ResponseAborted|UserFacingError|ConflictError|AlumnaSessionError)$/;

/** ¿Es de Next, de la persona o de su conexión, y no una falla del servidor? Solo para lo que llega sin prefijo. */
export function esAjeno(err: unknown): boolean {
  const texto = (clave: string) => {
    const v = campo(err, clave);
    return typeof v === 'string' ? v : '';
  };
  if (DIGEST_DE_NEXT.test(texto('digest')) || NOMBRE_AJENO.test(texto('name')) || MENSAJE_AJENO.test(texto('message'))) return true;
  if (texto('code') === 'ECONNRESET' && texto('message') === 'aborted') return true;
  const estado = campo(err, 'statusCode');
  return typeof estado === 'number' && estado >= 400 && estado < 500;
}
