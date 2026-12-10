import type { ComponentType } from 'react';
import type { ClaseEquipo } from '@/lib/equipo/dia';
import type { Celebrar } from '@/lib/equipo/inicio/celebrar';
import type { Numeros } from '@/lib/equipo/inicio/numeros';
import type { Quien } from '@/lib/equipo/inicio/saludo';
import type { Tarjeta } from '@/lib/equipo/inicio/te-esperan';
import type { DiaCoach } from '@/lib/equipo/inicio/textos';
import type { Renglon } from '@/lib/equipo/inicio/ultimo';
import { TeEsperan } from './te-esperan';

/*
 * Cómo se dibuja cada sección del Inicio. La usan la pieza de servidor (secciones.tsx) y «Intentar de nuevo» (seccion.tsx),
 * que vuelve a pedir su dato y lo pinta en el navegador. Todo lo que se junta aquí llega al navegador: de los archivos que
 * leen la base, solo tipos (`import type`); valores, solo de `fechas.ts`, `enlaces.ts`, `textos.ts` y `@/lib/booking/time`.
 */

/** Lo que lee cada sección: lo mismo que devuelve `inicioSeccionAction` con su clave. */
export type DatosDeSeccion = {
  'te-esperan': Tarjeta[];
  celebrar: Celebrar[];
  clases: ClaseEquipo[];
  seguimiento: Numeros;
  numeros: Numeros;
  ultimo: Renglon[];
  semana: DiaCoach[] | null;
};
export type Seccion = keyof DatosDeSeccion;

/** `quien`: qué Inicio es (cambia títulos y ligas). `ahora`: la hora con la que se leyó, para no mirar otra en el navegador. */
export type PropsVista<S extends Seccion> = { datos: DatosDeSeccion[S]; quien: Quien; ahora: Date };

/** Todavía sin dibujo: cada pieza cambia su renglón de abajo por su vista. */
const SinVista = () => null;

export const VISTAS: { [S in Seccion]: ComponentType<PropsVista<S>> } = {
  'te-esperan': TeEsperan,
  celebrar: SinVista,
  clases: SinVista,
  seguimiento: SinVista,
  numeros: SinVista,
  ultimo: SinVista,
  semana: SinVista,
};
