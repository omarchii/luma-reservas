/** Las hojas de la muestra de reservar; su nombre va en `?abierta=`. Aparte: lo leen la página (servidor) y la muestra (navegador). */
export const CASOS = ['reservar', 'lugar', 'llena', 'dias', 'flechas', 'suya'] as const;
export type Caso = (typeof CASOS)[number];
export const esCaso = (v: unknown): v is Caso => CASOS.some((c) => c === v);
