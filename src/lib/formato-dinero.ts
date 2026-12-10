/*
 * El dinero como lo escribe LÜMA. Puro y sin imports: lo usan el servidor, la app de la alumna y los componentes de cliente
 * del panel (plan de Alumnas, tarea 2). Vivía en `src/lib/alumna/precios.ts`, que lee la base; ese archivo lo vuelve a
 * exportar, así que quien lo importaba de ahí no cambia.
 */

/** «$1,450»: pesos sin centavos (los redondea), como la web. */
export const formatMXN = (cents: number) => `$${new Intl.NumberFormat('es-MX', { maximumFractionDigits: 0 }).format(Math.round(cents / 100))}`;
