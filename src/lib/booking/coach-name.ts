/*
 * Cómo se nombra a una coach en la app de la alumna y en sus avisos (plan del 2c, lectura 6).
 * La ficha del equipo guarda el nombre completo; la app usa el de todos los días.
 */

const words = (name: string) => name.trim().split(/\s+/).filter(Boolean);

/**
 * Con una o dos palabras, completo («Gaby», «Mary Tere»); con tres o más, la primera
 * («Valeria de Santiago Ruiz» → «Valeria»). Si el estudio quiere otro, se pide en la sección 11 de la spec.
 */
export function coachShortName(name: string): string {
  const w = words(name);
  return w.length >= 3 ? w[0] : w.join(' ');
}

/** Donde cabe una palabra (el cuadro de la semana): «Mary». */
export function coachFirstName(name: string): string {
  return words(name)[0] ?? '';
}
