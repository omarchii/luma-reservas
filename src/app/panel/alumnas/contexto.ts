'use client';

import { createContext, useContext } from 'react';
import type { Ficha } from '@/lib/equipo/ficha';
import type { PermissionKey } from '@/lib/permissions/catalog';
import type { DireccionAlumnas } from '@/lib/panel/alumnas/direccion';

/** Lo que se abre encima en Alumnas. Las de la ficha leen la ficha abierta del contexto (`ficha`). */
export type HojaDeAlumnas =
  | { tipo: 'alta' }
  | { tipo: 'vender' }
  | { tipo: 'reservar' }
  | { tipo: 'devolver'; bookingId: string }
  | { tipo: 'ajustar'; packageId: string }
  | { tipo: 'cambiar'; bookingId: string }
  | { tipo: 'datos' }
  | { tipo: 'nota' };

/** Lo que recibe cada hoja: la suya, si está abierta y cómo cerrarla (los dos nombres de `HojaD33`, A1). */
export type PropsDeHoja<T extends HojaDeAlumnas['tipo']> = { hoja: Extract<HojaDeAlumnas, { tipo: T }>; open: boolean; onOpenChange: (open: boolean) => void };

/**
 * Lo común a todo Alumnas: los permisos de la persona (los vuelve a revisar el servidor), la dirección, la ficha abierta
 * (`null` si no hay, si no se pudo leer o si no es de una alumna) e `ir`, que cambia la lista **en su lugar**
 * (`router.replace`): el filtro y la búsqueda son cómo se ve la lista, no pantallas, y Atrás no los recorre. `ir` arma la
 * dirección solo con lo que recibe: para cambiar el filtro sin perder la búsqueda ni la ficha, `ir({ ...direccion, filtro })`;
 * para «Ver todas», `ir({ q: direccion.q, alumna: direccion.alumna })`. La ficha se abre con `abrirFicha` (nunca con
 * `ir({ alumna })` ni con un `Link` que haga push sin marcar) y se cierra con `cerrarFicha` (`alCerrarLaFicha`, direccion.ts):
 * abierta desde la lista, la ✕, el gesto, el primer paso de «dónde estás» y Atrás dejan lo mismo, la lista; llegada de
 * fuera, la ✕ y el gesto del celular regresan como Atrás a la pantalla de donde venía (D-56) y «Alumnas» de «dónde estás»
 * lleva a la lista.
 */
export type ContextoDeAlumnas = {
  permisos: ReadonlySet<PermissionKey>;
  direccion: DireccionAlumnas;
  ficha: Ficha | null;
  ir: (d: Partial<DireccionAlumnas>) => void;
  /** Abre esa ficha sobre la lista como se ve (push, y recuerda que se abrió aquí; con otra ya abierta, la cambia en su lugar). */
  abrirFicha: (id: string) => void;
  /** Con la ficha abierta desde la lista, `router.back()`; llegada de fuera, en celular la pantalla anterior del panel (D-56); si no, `router.replace(<la lista>)`. */
  cerrarFicha: () => void;
  /** Cualquier cambio de dirección de `ir` (buscar, filtrar, «Ver todas») o el `replace` de cerrar: la lista se queda a .6 (tarea 6); la ficha abierta no cambia. */
  yendo: boolean;
  /** Solo mientras `abrirFicha` abre otra ficha: la ficha pinta su forma de carga con esto (tarea 7), no con `yendo`, para que buscar o filtrar no la vuelva hueso ni cierre su sección abierta. */
  abriendo: boolean;
};

export const Contexto = createContext<ContextoDeAlumnas | null>(null);
export const Hojas = createContext<{ abrir: (h: HojaDeAlumnas) => void; cerrar: () => void } | null>(null);

export function useContextoDeAlumnas(): ContextoDeAlumnas {
  const c = useContext(Contexto);
  if (!c) throw new Error('useContextoDeAlumnas va dentro de AlumnasVista.');
  return c;
}

export function useHojasDeAlumnas() {
  const h = useContext(Hojas);
  if (!h) throw new Error('useHojasDeAlumnas va dentro de AlumnasVista.');
  return h;
}
