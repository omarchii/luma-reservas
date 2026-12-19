'use client';

import { createContext, useContext, useEffect } from 'react';
import type { Turno } from '@/lib/booking/turno';
import type { AlumnaDeLaClase } from '@/lib/equipo/alumna-clase';
import type { ClaseEquipo, ReservaEquipo } from '@/lib/equipo/dia';
import type { PermissionKey } from '@/lib/permissions/catalog';
import type { ClaseSola } from '@/lib/panel/clases/clase-sola';
import type { DireccionClases } from '@/lib/panel/clases/direccion';
import type { RenglonDeshecho } from '@/lib/panel/clases/semana';
import type { VentanaDeDias } from '@/lib/panel/clases/ventana';

export type ParteDelDia = 'dia' | 'manana' | 'tarde';

/** Lo que se abre encima en Clases. «Abrir ya toda la semana» no es hoja: la semana (B6) llama la acción y avisa «Listo». */
export type HojaDeClases =
  /** `turno`: desde la caja de un turno vacío de la semana; la hora con que abre es de ese turno o ninguna. */
  | { tipo: 'agregar'; dia: string; hora?: string; turno?: Turno }
  /** `paso`: en computadora, desde la lista (B8), directo a ese paso con lo que ya se leyó. */
  | { tipo: 'alumna'; clase: ClaseEquipo; reserva: ReservaEquipo; paso?: { cual: 'cancelar' | 'cambiar'; datos: AlumnaDeLaClase } }
  | { tipo: 'reservar'; dia: string; clase?: ClaseEquipo }
  | { tipo: 'cancelar-clase'; clase: ClaseEquipo }
  | { tipo: 'mover'; clase: ClaseEquipo }
  | { tipo: 'coach'; clase: ClaseEquipo }
  | { tipo: 'cerrar-dia'; dia: string }
  /**
   * `ids`: las que se van a abrir (`porReabrir`), para reconocer después un intento que se quedó sin respuesta. `horas`: sus
   * horas (`HH:MM`), que la hoja dibuja (bloque 8, punto 12).
   */
  | { tipo: 'reabrir'; dia: string; parte: ParteDelDia; ids: string[]; horas: string[] }
  | { tipo: 'abrir-ya'; dia: string }
  /**
   * «¿Abrir solo esta clase?» y «¿Cerrar esta clase?» (crítica 1, F1). `desde`: de dónde se tocó, para que «Ver la clase» la
   * abra como siempre (en el día, `abrirClase`; en la semana, `ir` a su día con la clase).
   */
  | { tipo: 'abrir-clase' | 'cerrar-clase'; clase: ClaseSola; desde: 'dia' | 'semana' }
  /** Lo que no regresó al «Deshacer» la semana (`des8`): se abre desde el aviso, aunque ya se esté viendo el día. */
  | { tipo: 'deshecho'; renglones: RenglonDeshecho[] };

/** Lo que recibe cada hoja: la suya, si está abierta y cómo cerrarla (la `HojaD33` de A1 usa estos dos nombres). */
export type PropsDeHoja<T extends HojaDeClases['tipo']> = { hoja: Extract<HojaDeClases, { tipo: T }>; open: boolean; onOpenChange: (open: boolean) => void };

/**
 * Lo común a todo Clases: los permisos de la persona (los vuelve a revisar el servidor), la ventana de días, el día de la
 * dirección, el nombre de la parte («Clases» o «Mis clases») e `ir`, que cambia la dirección sin perder el lugar; `yendo`
 * mientras llega la pantalla nueva (las vistas enseñan su forma de cargando). Las clases se abren con `abrirClase` (nunca
 * con `ir({ clase })` ni con un `Link` que haga push sin marcar) y se cierran con `cerrarClase`: así la ✕, el gesto, el
 * primer paso de «dónde estás» y Atrás dejan lo mismo, el día (contrato de A5). Solo la semana las abre con
 * `ir({ dia, clase })`: es de otro día y detrás queda la semana, no el día; sin marcar, la ✕ deja el día y Atrás la semana.
 */
export type ContextoDeClases = {
  permisos: ReadonlySet<PermissionKey>;
  ventana: VentanaDeDias;
  dia: string;
  titulo: 'Clases' | 'Mis clases';
  ir: (d: Partial<DireccionClases>) => void;
  /** Abre esa clase del día de la dirección (push, y recuerda que se abrió aquí; con otra ya abierta, la cambia en su lugar). */
  abrirClase: (id: string) => void;
  /** `router.back()` si la clase se abrió desde el día en esta visita; si se llegó directo, `router.replace(<el día>)`. */
  cerrarClase: () => void;
  yendo: boolean;
  /**
   * El día al que se va (con `ir({ dia })`) mientras llega; `null` si no se va a otro. El día enseña su forma de cargando solo
   * con este: al abrir o cerrar una clase (`yendo`) sus tarjetas se quedan montadas, y el foco regresa a la que se tocó.
   */
  yendoA: string | null;
  /** La clase a la que se va (con `abrirClase`) mientras llega; `null` al cerrar una o al cambiar de día. Solo con este la clase enseña su forma de cargando. */
  yendoAClase: string | null;
  /** La hora, por minutos: la del servidor en el primer pintado y la del aparato después (`use-reloj.ts`). Una sola para todo Clases. */
  ahora: Date;
  /** Que la pantalla no se vuelva a leer sola mientras algo se guarda. Se usa con `useGuardando`. */
  ocupar: () => () => void;
};

export const Contexto = createContext<ContextoDeClases | null>(null);
export const Hojas = createContext<{ abrir: (h: HojaDeClases) => void; cerrar: () => void } | null>(null);

export function useContextoDeClases(): ContextoDeClases {
  const c = useContext(Contexto);
  if (!c) throw new Error('useContextoDeClases va dentro de ClasesVista.');
  return c;
}

/** Mientras `guardando`, la pantalla no se vuelve a leer sola al pasar la hora de una clase (`useReleer`). Las hojas abiertas ya cuentan. */
export function useGuardando(guardando: boolean): void {
  const { ocupar } = useContextoDeClases();
  useEffect(() => (guardando ? ocupar() : undefined), [guardando, ocupar]);
}

export function useHojasDeClases() {
  const h = useContext(Hojas);
  if (!h) throw new Error('useHojasDeClases va dentro de ClasesVista.');
  return h;
}
