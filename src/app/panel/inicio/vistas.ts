import type { ComponentType } from 'react';
import type { Celebrar } from '@/lib/equipo/inicio/celebrar';
import type { ClasesDeHoy } from '@/lib/equipo/inicio/hoy';
import type { Numeros } from '@/lib/equipo/inicio/numeros';
import type { Quien } from '@/lib/equipo/inicio/saludo';
import type { Tarjeta } from '@/lib/equipo/inicio/te-esperan';
import type { DiaCoach } from '@/lib/equipo/inicio/textos';
import type { Renglon } from '@/lib/equipo/inicio/ultimo';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { VistaCelebrar } from './celebrar';
import { VistaClases } from './clases-hoy';
import { VistaUltimo } from './lo-ultimo';
import { VistaNumeros } from './numeros';
import { VistaSeguimiento } from './seguimiento';
import { VistaSemana } from './semana-coach';
import { TeEsperan } from './te-esperan';

/*
 * Cómo se dibuja cada sección del Inicio. La usan la pieza de servidor (secciones.tsx) y «Intentar de nuevo» (seccion.tsx),
 * que vuelve a pedir su dato y lo pinta en el navegador. Todo lo que se junta aquí llega al navegador: ningún
 * valor puede venir de un archivo que lea la base, ni por medio de otro; de esos, solo tipos (`import type`). No lo ven `tsc`
 * ni Vitest: sale en `pnpm build`.
 */

/** Lo que lee cada sección: los `datos` de `inicioSeccionAction` con su clave. */
export type DatosDeSeccion = {
  'te-esperan': Tarjeta[];
  celebrar: Celebrar[];
  clases: ClasesDeHoy;
  seguimiento: Numeros;
  numeros: Numeros;
  ultimo: Renglon[];
  semana: DiaCoach[] | null;
};
export type Seccion = keyof DatosDeSeccion;

/**
 * `quien`: qué Inicio es (cambia títulos y ligas). `permisos`: los de la persona que se ve, para lo que el dato no dice (un
 * teléfono vacío es «no tiene» o «no lo puedes ver»). `ahora`: la hora del servidor con la que se leyó, para no mirar la
 * del aparato.
 */
export type PropsVista<S extends Seccion> = { datos: DatosDeSeccion[S]; quien: Quien; permisos: PermissionKey[]; ahora: Date };
export type Vista<S extends Seccion> = ComponentType<PropsVista<S>>;

export const VISTAS: { [S in Seccion]: Vista<S> } = {
  'te-esperan': TeEsperan,
  celebrar: VistaCelebrar,
  clases: VistaClases,
  seguimiento: VistaSeguimiento,
  numeros: VistaNumeros,
  ultimo: VistaUltimo,
  semana: VistaSemana,
};
