'use client';

import type { ReactNode } from 'react';
import type { ActionResult } from '@/lib/action-result';
import type { OpcionPuesto } from './cuenta';

export type PasoSuPuestoProps = {
  id: string;
  persona: string;
  /** La clave del puesto de hoy; null si no tiene. */
  puestoDeHoy: string | null;
  puestos: OpcionPuesto[];
  pc: boolean;
  alCerrar: () => void;
  /**
   * Guarda el puesto elegido. En la app, `CuentaPersona` siempre lo pasa (`cambiarPuesto` de `usePermisos`): se forma detrás
   * de los permisos que se estén guardando y cierra los «Deshacer» de antes. No llamar a `cambiarPuestoAction` directo.
   */
  guardar: (puesto: string) => Promise<ActionResult<unknown>>;
};

/** Clase de la hoja de computadora según cuántos puestos hay (B5: 720 de ancho con cinco o más). */
export function claseDeHojaSuPuesto(cuantos: number): string | undefined {
  void cuantos;
  return undefined;
}

/** La hoja «Su puesto». B4 la deja vacía; la llena B5. */
export function PasoSuPuesto(props: PasoSuPuestoProps): ReactNode {
  void props;
  return null;
}
