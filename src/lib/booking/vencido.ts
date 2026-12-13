/**
 * Al devolver una clase desde su ficha («Devolver una clase», Alumnas), el paquete cuenta como vencido desde su último día
 * (caso 3 de la revisión del dinero de Fable, decidido por el usuario el 2026-12-12): devuelta ese día, la clase moría a
 * medianoche. Pide lo mismo que con el paquete vencido: «Devolver con el paquete vencido» y días desde hoy, y las que no
 * usó se cierran antes del +1. Puro: lo usan el servidor (`devolverEnTx`, la ficha) y la hoja en el navegador.
 * «Cancelar tarde y regresar» de Clases no lo usa: su hoja no tiene los días (sigue «vencido» = antes de hoy).
 */
export const vencidoAlDevolver = (expiresOn: string, hoy: string): boolean => expiresOn <= hoy;
