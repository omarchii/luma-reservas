import type { IconoApp } from '@/lib/ajustes/icono';

/*
 * Ajustes › Ícono de la app (spec del panel, sección 9; dibujo `icono`, fuente/p3-linea.js:292-304, con las cinco de la
 * D-59). Puro: lo usa el navegador (de `@/lib/ajustes/icono`, que lee la base, solo el tipo).
 */

/** El nombre corto de cada opción, el del dibujo (ICS, p3-linea.js:295): dice el fondo. Uno por cada una de `ICONOS_APP`: la prueba lo cuida. */
export const NOMBRE_CORTO: Readonly<Record<IconoApp, string>> = {
  'marfil-carbon': 'Marfil',
  marfil: 'Marfil y tierra',
  tierra: 'Tierra',
  carbon: 'Carbón',
  ele: 'La L',
};

/** Lo que dice cada opción: el de hoy lleva «· hoy» (p3-linea.js:302). */
export const textoOpcion = (i: IconoApp, hoy: IconoApp) => (i === hoy ? `${NOMBRE_CORTO[i]} · hoy` : NOMBRE_CORTO[i]);

/**
 * El botón (p3-linea.js:303): con otro elegido, «Usar el ícono carbón» (la L, «Usar la L»); recién guardado, «Es el ícono
 * de hoy»; con el de hoy, «Elige otro para cambiarlo». Los dos últimos, apagados.
 */
export function botonIcono(elegido: IconoApp, hoy: IconoApp, recien: boolean): { texto: string; puede: boolean } {
  if (elegido !== hoy) return { texto: elegido === 'ele' ? 'Usar la L' : `Usar el ícono ${NOMBRE_CORTO[elegido].toLowerCase()}`, puede: true };
  return { texto: recien ? 'Es el ícono de hoy' : 'Elige otro para cambiarlo', puede: false };
}

/**
 * El único renglón de apoyo (D-54), el del dibujo (p3-linea.js:303). En iPhone el ícono de inicio no cambia hasta volver a
 * instalar la app; en Android cambia solo y en computadora con «Revisar actualización» (plan de la venta, renglones 3497 a
 * 3508). El plan propone «En iPhone, quien ya la tiene…» (duda nueva 4): va el texto del dibujo hasta que el usuario decida.
 */
export const NOTA_IPHONE = 'Quien ya la tiene lo ve al volver a instalarla.';
export const LISTO_ICONO = 'Listo. La app ya lleva este ícono.';
