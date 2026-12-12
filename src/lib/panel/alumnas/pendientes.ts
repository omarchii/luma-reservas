/*
 * La venta pendiente de las hojas que venden (revisión aparte del plan de Alumnas, B1). Si al guardar no llega respuesta
 * (la red se cayó), la venta pudo quedar en el servidor. Cerrar la hoja y volver a abrirla con un `ventaId` nuevo dejaría
 * dos ventas por un solo cobro; por eso la hoja guarda aquí su id y, al volver a abrir, lo reusa: el servidor devuelve la
 * primera (`unaSolaVez`, ventas.ts) o, si cambió algo, `VENTA_REPETIDA`. Con cualquier respuesta del servidor (bien o
 * error), se suelta. Vive en la memoria de la página (un `Map` del módulo): se pierde al recargar, y entonces la ficha ya se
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

/** Al guardar sin respuesta (la red se cayó): la próxima vez que se abra esa hoja, con los mismos ids. */
export function guardarPendiente(llave: string, p: Pendiente): void {
  PENDIENTES.set(llave, { ...p });
}

/** Con cualquier respuesta del servidor (bien o con error): ya no hay nada pendiente. */
export function soltarPendiente(llave: string): void {
  PENDIENTES.delete(llave);
}
