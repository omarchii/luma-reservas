/** Las hojas de una pantalla del panel: cuál, si está a la vista y qué apertura es (`vez`, la `key` de la hoja). */
export type EstadoDeHojas<H> = { hoja: H | null; abierta: boolean; vez: number };

export const abrirHoja = <H>(e: EstadoDeHojas<H>, hoja: H): EstadoDeHojas<H> => ({ hoja, abierta: true, vez: e.vez + 1 });

/** Cierra la apertura `vez`. Si ya no es la actual (guardaba, la cerraron y se abrió otra), no hace nada. */
export const cerrarHoja = <H>(e: EstadoDeHojas<H>, vez: number): EstadoDeHojas<H> => (e.abierta && e.vez === vez ? { ...e, abierta: false } : e);
