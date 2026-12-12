import { addDays, isRealDate, weekdayOf } from '@/lib/booking/time';

/*
 * La dirección de Clases (spec 6.2). `?dia=` y `&clase=` son un contrato con el Inicio (`hrefDelDia`, `hrefDeClase` en
 * src/lib/equipo/inicio/enlaces.ts): se guardan en los avisos de la coach y no se cambian. `&vista=semana&semana=<lunes>`
 * es nuevo y solo suma. Lo que no se entiende se ignora: una fecha inválida es hoy.
 */
export type DireccionClases = { dia: string; clase: string | null; vista: 'dia' | 'semana'; semana: string | null };

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const primero = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** El lunes de la semana de esa fecha (0 = lunes, como `weekdayOf`). */
export const lunesDe = (fecha: string) => addDays(fecha, -weekdayOf(fecha));

export function leerDireccion(sp: Record<string, string | string[] | undefined>, hoy: string): DireccionClases {
  const dia = primero(sp.dia);
  const clase = primero(sp.clase);
  const semana = primero(sp.semana);
  return {
    dia: dia && isRealDate(dia) ? dia : hoy,
    clase: clase && ID.test(clase) ? clase : null,
    vista: primero(sp.vista) === 'semana' ? 'semana' : 'dia',
    semana: semana && isRealDate(semana) && weekdayOf(semana) === 0 ? semana : null,
  };
}

/** Para `{ dia }` y `{ dia, clase }` da lo mismo que `hrefDelDia` y `hrefDeClase` (se prueba). */
export function hrefClases(d: Partial<DireccionClases>): string {
  const p: string[] = [];
  if (d.dia) p.push(`dia=${d.dia}`);
  if (d.clase) p.push(`clase=${d.clase}`);
  if (d.vista === 'semana') {
    p.push('vista=semana');
    if (d.semana) p.push(`semana=${d.semana}`);
  }
  return p.length > 0 ? `/panel/clases?${p.join('&')}` : '/panel/clases';
}

/*
 * Abrir y cerrar una clase sin dejar entradas de más en el historial (contrato de A5). `aqui`: la clase que tiene el día justo
 * detrás, porque se abrió desde él en esta visita; `abierta`: la que de verdad se ve (una dirección con una clase que esta
 * persona no ve no abre ninguna).
 */

/** Con otra ya abierta, la nueva toma su lugar: cerrarla deja el día solo si la de antes lo tenía detrás. */
export function alAbrirClase(o: { aqui: string | null; abierta: string | null; nueva: string }): { como: 'push' | 'replace'; aqui: string | null } {
  if (o.abierta === null) return { como: 'push', aqui: o.nueva };
  return { como: 'replace', aqui: o.aqui === o.abierta ? o.nueva : null };
}

/** `back` solo si la de detrás es el día: si se llegó directo, o un aviso abrió otra encima, el día toma su lugar. */
export const alCerrarClase = (o: { aqui: string | null; abierta: string | null }): 'back' | 'replace' => (o.aqui !== null && o.aqui === o.abierta ? 'back' : 'replace');
