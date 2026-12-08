import type { Filtro } from '../senas';

/*
 * Frases y cuentas puras del Inicio. Sin lecturas de la base: las vistas de cliente (`vistas.ts`, «Intentar de nuevo»)
 * importan de aquí, y un archivo que lee la base arrastraría `node:fs` al navegador (segunda revisión, N1).
 */
export const plural = (n: number, una: string, varias: string) => `${n} ${n === 1 ? una : varias}`;

export type Grupo = 'vencen_pronto' | 'sin_venir' | 'solo_muestra';

/** Para seguimiento: los tres grupos en su orden, sin los que están en 0 (5.6). Cuenta alumnas, no paquetes. */
export function seguimientoDe(c: Record<Filtro, number>): { clave: Grupo; n: number }[] {
  return (['vencen_pronto', 'sin_venir', 'solo_muestra'] as const).map((clave) => ({ clave, n: c[clave] })).filter((x) => x.n > 0);
}

/** El texto bajo cada número (5.6 y 5.7). */
export function textoDe(clave: Grupo | 'nuevas', n: number, sinVenirDias: number): string {
  const uno = n === 1;
  switch (clave) {
    case 'vencen_pronto':
      return uno ? 'paquete por vencer' : 'paquetes por vencer';
    case 'sin_venir':
      return `sin venir ${sinVenirDias} días`;
    case 'solo_muestra':
      return uno ? 'muestra sin paquete' : 'muestras sin paquete';
    case 'nuevas':
      return uno ? 'alumna nueva' : 'alumnas nuevas';
  }
}
