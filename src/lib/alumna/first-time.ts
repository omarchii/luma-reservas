/*
 * La primera vez de una alumna es un paso a paso (spec 2A, sección 2): Tus datos → Tu plan y pago (3) → Conócete.
 * Se arma desde esta lista, igual que el menú: el 2b pone «Tus datos» y «Conócete»; el 3 agrega «Tu plan» en medio.
 * El letrero «Paso x de N» sale de aquí. Mientras le falte un paso, toda pantalla con cuenta la manda a /entrar,
 * que abre ese paso (src/app/alumna/entrar/entrar-flow.tsx, STEP_SCREENS).
 */

/** Lo que hace falta saber de la alumna para decidir sus pasos. El 3 le agrega lo suyo (si ya trae clases). */
export type FirstTimeFacts = { profileComplete: boolean; healthAskedAt: Date | null };

export type FirstTimeStepDef = {
  key: string;
  /** Como sale en el letrero: «Paso 2 de 3 · Tu plan». */
  name: string;
  /** Su lugar en la fila: Tus datos 10, Conócete 90. «Tu plan» va en medio. */
  order: number;
  /**
   * ¿Este paso le toca? Tiene que dar lo mismo de principio a fin de su primera vez: si cambiara a la mitad
   * (por ejemplo, al pagar), el letrero «Paso x de N» cambiaría de cuenta.
   */
  applies: (a: FirstTimeFacts) => boolean;
  /** ¿Ya lo hizo? */
  done: (a: FirstTimeFacts) => boolean;
  /**
   * Si su pantalla se parte en varias páginas, el nombre de cada una: cada página cuenta en «Paso x de N». Sin esto, una
   * sola página con el nombre del paso. Conócete se parte en «Tu salud» y «Tu contacto» para que la hoja del celular no
   * pase de 85 % del alto (D-64).
   */
  pages?: string[];
};

export const FIRST_TIME: FirstTimeStepDef[] = [
  { key: 'datos', name: 'Tus datos', order: 10, applies: () => true, done: (a) => a.profileComplete },
  // Guardarla deja la fecha: ya no se le pide. No se salta: lesión, embarazo y la casilla son obligatorios (el contacto no).
  { key: 'conocete', name: 'Conócete', order: 90, applies: () => true, done: (a) => a.healthAskedAt !== null, pages: ['Tu salud', 'Tu contacto'] },
];

/** `n`: el número de su primera página; `pages`: el nombre de cada una (la segunda es la `n + 1`). */
export type FirstTimeStep = { key: string; name: string; n: number; of: number; pages: string[] };

const pagesOf = (s: FirstTimeStepDef) => s.pages ?? [s.name];

/** El paso que le falta, con su lugar en la cuenta («Paso n de of»), o null si ya terminó la primera vez. */
export function firstTimeStep(a: FirstTimeFacts, steps: FirstTimeStepDef[] = FIRST_TIME): FirstTimeStep | null {
  const mine = steps.filter((s) => s.applies(a)).sort((x, y) => x.order - y.order);
  const i = mine.findIndex((s) => !s.done(a));
  if (i < 0) return null;
  const before = mine.slice(0, i).reduce((sum, s) => sum + pagesOf(s).length, 0);
  const of = mine.reduce((sum, s) => sum + pagesOf(s).length, 0);
  return { key: mine[i].key, name: mine[i].name, n: before + 1, of, pages: pagesOf(mine[i]) };
}
