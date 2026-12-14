/**
 * Las salidas de la pantalla que se ve (su ✕ o su flecha), en el orden en que se montaron: el gesto de regresar hace lo
 * mismo que la última (DESIGN_RULES §6). Una página lleva a veces dos, la de celular y la de computadora, con el mismo
 * regreso: quitar una deja la otra. Sin ninguna (las pantallas de la barra de abajo), el gesto no hace nada.
 */
export const ponerSalida = <T>(salidas: readonly T[], salida: T): readonly T[] => [...salidas.filter((s) => s !== salida), salida];

export const quitarSalida = <T>(salidas: readonly T[], salida: T): readonly T[] => salidas.filter((s) => s !== salida);

export const salidaDelGesto = <T>(salidas: readonly T[]): T | null => salidas.at(-1) ?? null;
