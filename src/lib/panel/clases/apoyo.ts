import { SOLO_ESTA_VEZ } from './agregar';

/*
 * El renglón de apoyo de «¿Volver a abrir…?», «Agregar una clase», «Mover la clase» y «¿Quién da la clase?» (bloque 8,
 * punto 13; D-65): uno solo por hoja, en celular y computadora. Manda el error; si no hay y la coach que dará la clase no
 * tiene cuenta (no le llega el aviso), «… no tiene cuenta: avísale tú.»; si no, el de siempre de esa hoja.
 */

export const APOYO_REABRIR = 'Vuelven vacías: las reservas no regresan.';
export const APOYO_AGREGAR = SOLO_ESTA_VEZ;
export const APOYO_MOVER = 'Conservan su lugar o cancelan sin costo.';
/**
 * «Solo esta clase; después sigue Mary Tere.» `deSiempre`: el nombre corto de quien la da la semana que sigue
 * (`CoachesDeLaClase.deSiempre`); `null` es una clase extra: no hay quien siga, y dice que es solo esta vez.
 */
export const apoyoCoach = (deSiempre: string | null) => (deSiempre === null ? SOLO_ESTA_VEZ : `Solo esta clase; después sigue ${deSiempre}.`);

/** «Ross no tiene cuenta: avísale tú.» Con el nombre corto de la coach. */
export const noTieneCuenta = (nombre: string) => `${nombre} no tiene cuenta: avísale tú.`;

/** El nombre corto de la coach si no tiene cuenta; si la tiene (o no hay coach elegida), `null`. */
export const sinCuentaDe = (coach: { short: string; sinCuenta: boolean } | null | undefined) => (coach?.sinCuenta ? coach.short : null);

/** El único renglón de la hoja. `sinCuenta`: el nombre corto de la coach sin cuenta, o `null`. Un error vacío no cuenta. */
export function renglonDeApoyo({ error, sinCuenta, deSiempre }: { error: string | null | undefined; sinCuenta: string | null; deSiempre: string }): string {
  if (error) return error;
  return sinCuenta !== null ? noTieneCuenta(sinCuenta) : deSiempre;
}
