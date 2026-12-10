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
