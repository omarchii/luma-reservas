/*
 * La venta pendiente de las hojas que venden (revisión aparte del plan de Alumnas, B1; revisiones de la tarea 4). Si al
 * guardar no llega respuesta (la red se cayó, o la hoja se cerró o se recargó la página mientras iba en camino), la venta
 * pudo quedar en el servidor. Volver a abrir con un `ventaId` nuevo dejaría dos ventas por un solo cobro; por eso la hoja
 * guarda aquí su id **antes de mandar** y, al volver a abrir, lo reusa: el servidor devuelve la primera (`unaSolaVez`,
 * ventas.ts) o, si cambió algo, `VENTA_REPETIDA`. Se suelta cuando el servidor dice qué pasó con ese id
 * (`empiezaIntento`, `respondioIntento`; las reglas, en `guardarVenta`).
 *
 * Vive en el `sessionStorage` de la pestaña (aguanta la recarga y no pasa a otras pestañas); si no lo hay o no deja
 * escribir, en la memoria de la página. Solo se guardan la llave, los ids y la cuenta de intentos: nunca montos ni formas de
 * pago. Solo se escribe desde lo que se toca (en el navegador).
 *
 * Una llave por hoja: `vender:${studentId}` (4), `alta:${huella}` (9), `llego:${classId}:${huella}` (13) y
 * `vender-y-reservar:${studentId}:${classId}` (14); `huella`, el `studentId` o, si es nueva, `nueva:${celular}`
 * normalizado: la llave lleva a la persona. **Para el alta (9) y «Llegó sin reserva» (13) con alumna nueva:** si la llave
 * cambia al guardar (se corrigió el celular), se consulta `pendienteDe(llaveNueva)` antes de mandar y, si la llave de
 * antes tiene un id con intentos sin respuesta, no se pisa ni se suelta: ese id pudo quedar con el celular de antes.
 *
 * **Caduca** (revisión adversaria del dinero de Alumnas, 1): pasados `PENDIENTE_MINUTOS` desde el último intento con ese id,
 * se suelta sola y la siguiente venta sale con id nuevo. Sin esto, una venta que se quedó sin respuesta (y sí quedó) se
 * reusaba semanas después en la misma pestaña, el servidor devolvía la vieja como bien y la renovación de verdad no se
 * guardaba (cobrada sin paquete). Dentro de la ventana, el doble toque y el reintento siguen con el mismo id.
 */

export type Pendiente = { ventaId: string; altaId?: string };

/**
 * Cuánto vive una pendiente desde su último intento: 15 minutos. Es lo que tarda de más el caso que protege (la red se cae,
 * se cierra la hoja, se vuelve a abrir y se reintenta: segundos o pocos minutos; una acción que no contesta se da por
 * perdida mucho antes), y queda muy por debajo de la siguiente venta de verdad a la misma persona (otro día). Es lo mismo
 * que dura «Deshacer» (`DESHACER_MINUTOS`, saldo.ts).
 */
export const PENDIENTE_MINUTOS = 15;
const VENTANA_MS = PENDIENTE_MINUTOS * 60_000;

/**
 * Lo que se guarda: los ids, cuántos intentos con ese `ventaId` siguen sin respuesta del servidor (en camino o perdidos) y
 * `desde`, la hora (ms) del último intento o de cuando se guardó.
 */
type Guardado = Pendiente & { dudosos: number; desde: number };

const PREFIJO = 'luma:venta-pendiente:';
const MEMORIA = new Map<string, Guardado>();

function almacen(): Storage | null {
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    return null; // un navegador que no deja ni leerlo
  }
}

/** Solo lo que tiene forma de pendiente; lo demás (roto, de otra versión) no cuenta. */
function deTexto(texto: string): Guardado | null {
  try {
    const o: unknown = JSON.parse(texto);
    if (typeof o !== 'object' || o === null) return null;
    const { ventaId, altaId, dudosos, desde } = o as Record<string, unknown>;
    if (typeof ventaId !== 'string' || !ventaId) return null;
    if (altaId !== undefined && typeof altaId !== 'string') return null;
    if (typeof dudosos !== 'number' || !Number.isInteger(dudosos) || dudosos < 0) return null;
    // Sin su hora (de antes de que caducaran) no se sabe cuándo nació: no cuenta.
    if (typeof desde !== 'number' || !Number.isFinite(desde)) return null;
    return altaId === undefined ? { ventaId, dudosos, desde } : { ventaId, altaId, dudosos, desde };
  } catch {
    return null;
  }
}

function leerSinVer(llave: string): Guardado | null {
  const s = almacen();
  if (s) {
    try {
      const texto = s.getItem(PREFIJO + llave);
      if (texto !== null) return deTexto(texto);
    } catch {
      // sigue con la memoria
    }
  }
  return MEMORIA.get(llave) ?? null;
}

/**
 * Lo guardado en esa llave, si sigue en su ventana. La que caducó se borra y no cuenta. Una con la hora más de la ventana
 * en el futuro (el reloj del equipo se movió) tampoco: no se sabe cuándo nació.
 */
function leer(llave: string): Guardado | null {
  const g = leerSinVer(llave);
  if (g && Math.abs(Date.now() - g.desde) > VENTANA_MS) {
    borrar(llave);
    return null;
  }
  return g;
}

function escribir(llave: string, g: Guardado): void {
  const limpio: Guardado =
    g.altaId === undefined ? { ventaId: g.ventaId, dudosos: g.dudosos, desde: g.desde } : { ventaId: g.ventaId, altaId: g.altaId, dudosos: g.dudosos, desde: g.desde };
  const s = almacen();
  if (s) {
    try {
      s.setItem(PREFIJO + llave, JSON.stringify(limpio));
      MEMORIA.delete(llave);
      return;
    } catch {
      // lleno o en privado: a la memoria
    }
  }
  MEMORIA.set(llave, limpio);
}

function borrar(llave: string): void {
  MEMORIA.delete(llave);
  try {
    almacen()?.removeItem(PREFIJO + llave);
  } catch {
    // nada que borrar
  }
}

/** La venta pendiente de esa hoja, o null (también si caducó). Al abrir la hoja, sus ids salen de aquí o se crean. */
export function pendienteDe(llave: string): Pendiente | null {
  const g = leer(llave);
  if (!g) return null;
  return g.altaId === undefined ? { ventaId: g.ventaId } : { ventaId: g.ventaId, altaId: g.altaId };
}

/**
 * La guarda (o la cambia): la próxima vez que se abra esa hoja, con los mismos ids. Con otro `ventaId`, la cuenta de
 * intentos dudosos empieza de cero (es otra venta).
 */
export function guardarPendiente(llave: string, p: Pendiente): void {
  const antes = leer(llave);
  escribir(llave, { ...p, dudosos: antes?.ventaId === p.ventaId ? antes.dudosos : 0, desde: Date.now() });
}

/** Ya no hay nada pendiente en esa hoja (ni intentos dudosos). */
export function soltarPendiente(llave: string): void {
  borrar(llave);
}

/*
 * Los intentos dudosos (segunda revisión de la tarea 4): los que se mandaron con el `ventaId` pendiente y de los que el
 * servidor todavía no dijo nada (van en camino o se quedaron sin respuesta). Mientras haya uno, ese id pudo quedar en el
 * servidor. La hoja se puede cerrar mientras guarda y volverse a abrir antes de la respuesta: por eso la venta queda
 * pendiente **antes** de mandar (`empiezaIntento`), y no solo al perder la respuesta.
 */

/**
 * Antes de mandar: la venta queda pendiente y este intento cuenta como dudoso hasta que el servidor responda. Su ventana
 * vuelve a empezar: cuenta desde el último intento.
 */
export function empiezaIntento(llave: string, p: Pendiente): void {
  const antes = leer(llave);
  escribir(llave, { ...p, dudosos: (antes?.ventaId === p.ventaId ? antes.dudosos : 0) + 1, desde: Date.now() });
}

/**
 * El servidor respondió a un intento con `ventaId`. `quedo`: esa venta está en el servidor (bien, o la repetida): se suelta.
 * Si no quedó (un error), este intento deja de ser dudoso y se suelta solo si no queda otro dudoso con ese id (uno que
 * se quedó sin respuesta pudo quedar). Si la pendiente ya es de otra venta (otro id) o ya se soltó, no se toca. Sin
 * respuesta (o con una que no dice si quedó) no se llama: el intento sigue dudoso.
 */
export function respondioIntento(llave: string, ventaId: string, quedo: boolean): void {
  const g = leer(llave);
  if (g?.ventaId !== ventaId) return;
  const quedan = Math.max(g.dudosos, 1) - 1;
  if (quedo || quedan <= 0) borrar(llave);
  else escribir(llave, { ...g, dudosos: quedan });
}
