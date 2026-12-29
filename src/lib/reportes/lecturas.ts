/*
 * Cuántas lecturas hace un reporte a la vez. El pool es de 10 conexiones para toda la app (`src/db/index.ts`): si un
 * reporte las tomara todas, una reserva esperaría su turno, y un reporte nunca frena una reserva (spec de reportes, §11).
 */

export const LECTURAS_A_LA_VEZ = 3;

/** Corre una lectura cuando le toca. Recibe una función, no la consulta ya empezada. */
export type Turno = <T>(leer: () => PromiseLike<T>) => Promise<T>;

/**
 * Un tope para todo un reporte: quien lo empieza lo crea y se lo pasa a las lecturas que llama. **Solo se forma cada
 * consulta, nunca una función que se vuelve a formar adentro**: esa ocuparía un lugar mientras espera otro, y con todos
 * así nadie avanza. Una función ajena que hace sus consultas en fila (`loadPackagesMany`) sí cuenta como una; a la que se
 * forma adentro (`leerPaquetesR`, `leerAcabados`, `evaluarAlumnas`) se le pasa el turno.
 */
export function conTope(tope = LECTURAS_A_LA_VEZ): Turno {
  let libres = tope;
  const fila: (() => void)[] = [];
  return async (leer) => {
    if (libres > 0) libres--;
    else await new Promise<void>((pasa) => fila.push(pasa));
    try {
      return await leer();
    } finally {
      // Si alguien espera, le pasa su lugar sin soltarlo: nadie que llegue en medio se cuela.
      const sigue = fila.shift();
      if (sigue) sigue();
      else libres++;
    }
  };
}
