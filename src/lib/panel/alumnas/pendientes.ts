/*
 * La venta pendiente de las hojas que venden (revisión aparte del plan de Alumnas, B1). Si al guardar no llega respuesta
 * (la red se cayó), la venta pudo quedar en el servidor. Cerrar la hoja y volver a abrirla con un `ventaId` nuevo dejaría
 * dos ventas por un solo cobro; por eso la hoja guarda aquí su id y, al volver a abrir, lo reusa: el servidor devuelve la
 * primera (`unaSolaVez`, ventas.ts) o, si cambió algo, `VENTA_REPETIDA`. Queda pendiente antes de mandar y se suelta cuando
 * el servidor dice qué pasó con ese id (`empiezaIntento`, `respondioIntento`). Vive en la memoria de la página (un `Map` del módulo): se pierde al recargar, y entonces la ficha ya se
 * leyó de nuevo. Solo se escribe desde lo que se toca (en el navegador). Una llave por hoja: `vender:${studentId}` (4),
 * `alta:${huella}` (9), `llego:${classId}:${huella}` (13) y `vender-y-reservar:${studentId}:${classId}` (14); `huella`, el
 * `studentId` o, si es nueva, `nueva:${celular}` normalizado: la llave lleva a la persona.
 */

export type Pendiente = { ventaId: string; altaId?: string };

const PENDIENTES = new Map<string, Pendiente>();

/** La venta pendiente de esa hoja, o null. Al abrir la hoja, sus ids salen de aquí o se crean. */
export function pendienteDe(llave: string): Pendiente | null {
  const p = PENDIENTES.get(llave);
  return p ? { ...p } : null;
}

/**
 * La guarda (o la cambia): la próxima vez que se abra esa hoja, con los mismos ids. Con otro `ventaId`, la cuenta de
 * intentos dudosos empieza de cero (es otra venta).
 */
export function guardarPendiente(llave: string, p: Pendiente): void {
  if (PENDIENTES.get(llave)?.ventaId !== p.ventaId) DUDOSOS.delete(llave);
  PENDIENTES.set(llave, { ...p });
}

/** Ya no hay nada pendiente en esa hoja (ni intentos dudosos). */
export function soltarPendiente(llave: string): void {
  PENDIENTES.delete(llave);
  DUDOSOS.delete(llave);
}

/*
 * Los intentos dudosos (segunda revisión de la tarea 4): los que se mandaron con el `ventaId` pendiente y de los que el
 * servidor todavía no dijo nada (van en camino o se quedaron sin respuesta). Mientras haya uno, ese id pudo quedar en el
 * servidor. La hoja se puede cerrar mientras guarda y volverse a abrir antes de la respuesta: por eso la venta queda
 * pendiente **antes** de mandar (`empiezaIntento`), y no solo al perder la respuesta.
 */
const DUDOSOS = new Map<string, number>();

/** Antes de mandar: la venta queda pendiente y este intento cuenta como dudoso hasta que el servidor responda. */
export function empiezaIntento(llave: string, p: Pendiente): void {
  guardarPendiente(llave, p);
  DUDOSOS.set(llave, (DUDOSOS.get(llave) ?? 0) + 1);
}

/**
 * El servidor respondió a un intento con `ventaId`. `quedo`: esa venta está en el servidor (bien, o la repetida): se suelta.
 * Si no quedó (un error), este intento deja de ser dudoso y se suelta solo si no queda otro dudoso con ese id (uno que
 * se quedó sin respuesta pudo quedar). Si la pendiente ya es de otra venta (otro id) o ya se soltó, no se toca. Sin
 * respuesta no se llama: el intento sigue dudoso.
 */
export function respondioIntento(llave: string, ventaId: string, quedo: boolean): void {
  if (PENDIENTES.get(llave)?.ventaId !== ventaId) return;
  const quedan = (DUDOSOS.get(llave) ?? 1) - 1;
  if (quedo || quedan <= 0) soltarPendiente(llave);
  else DUDOSOS.set(llave, quedan);
}
