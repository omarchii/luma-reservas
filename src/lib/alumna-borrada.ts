/*
 * Cómo queda la cuenta de una alumna que pidió que la borraran (`pnpm alumna:borrar`): su nombre y su correo. Aquí, para que
 * lo lean la app y el script sin traerse el borrado. Llega a un componente de cliente (por `booking/muestra.ts`): aquí nada
 * de `node:`.
 */

export const NOMBRE_BORRADA = 'Alumna borrada';
/** Un dominio reservado que nunca recibe correo (RFC 2606): no sirve para entrar. */
export const DOMINIO_BORRADA = 'alumna-borrada.invalid';

export const correoDeBorrada = () => `${crypto.randomUUID()}@${DOMINIO_BORRADA}`;
export const esCorreoDeBorrada = (correo: string) => correo.toLowerCase().endsWith(`@${DOMINIO_BORRADA}`);

/** El nombre de pila para una frase. De una borrada, completo: «Alumna reservó…» parece el nombre de alguien. */
export function nombreDePila(nombre: string): string {
  const n = nombre.trim();
  return n === NOMBRE_BORRADA ? n : (n.split(/\s+/)[0] ?? n);
}
