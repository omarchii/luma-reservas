/** ['a','b','c'] → "a, b y c" */
export function joinEs(items: readonly string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} y ${items[items.length - 1]}`;
}

/** Título de una solicitud de cambio: "Gaby pidió cambiar la presentación y la foto", o genérico si no se sabe qué. */
export function requestTitle(name: string, changes: readonly string[]) {
  return changes.length ? `${name} pidió cambiar ${joinEs(changes)}` : `${name} pidió un cambio en su perfil`;
}

/** «1 clase», «3 clases», «0 clases»: el número y la palabra que le toca. */
export const plural = (n: number, una: string, varias: string) => `${n} ${n === 1 ? una : varias}`;

/** «diciembre» → «Diciembre»: solo la primera letra en mayúscula; lo demás se queda como está. */
export const capitalizar = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** «  camila» → «C»: la letra que va en la foto sin foto o en el círculo, en el panel. */
export const inicial = (s: string) => s.trim().charAt(0).toUpperCase();
