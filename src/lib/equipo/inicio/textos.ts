/*
 * Frases y cuentas puras del Inicio. Sin lecturas de la base: las vistas de cliente (`vistas.ts`, «Intentar de nuevo»)
 * importan de aquí, y un archivo que lee la base arrastraría `node:fs` al navegador (segunda revisión, N1).
 */
export const plural = (n: number, una: string, varias: string) => `${n} ${n === 1 ? una : varias}`;
