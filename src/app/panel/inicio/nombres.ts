type Persona = { name: string; lastName: string };

/**
 * ¿Su nombre de pila es también el de otra en la misma lista? Las dos llevan apellido. Ella consigo misma, no; y con el
 * mismo nombre y apellido tampoco, porque el apellido no las distingue. Para todas las piezas del Inicio.
 */
export const seConfunde = (a: Persona, todas: readonly Persona[]) => todas.some((b) => b.name === a.name && b.lastName !== a.lastName);
