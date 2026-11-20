/** Los pasos de "Publicando…" y cuándo pasa a cada uno. Sin dependencias: lo prueban las unitarias. */
export const STEPS = ['Juntando tus cambios', 'Armando tu página', 'Listo en unos minutos'] as const;
/** Cuándo pasa a cada paso (ms desde que empezó la publicación). No sabemos cuánto falta: el último se queda hasta que termine. */
export const STEP_AT = [0, 1200, 2600];

/** El paso que toca a los `elapsed` ms de empezada. */
export function stepAt(elapsed: number) {
  let step = 0;
  STEP_AT.forEach((at, i) => {
    if (elapsed >= at) step = i;
  });
  return step;
}
