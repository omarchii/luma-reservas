/** ['a','b','c'] → "a, b y c" */
export function joinEs(items: readonly string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} y ${items[items.length - 1]}`;
}

/** Título de una solicitud de cambio: "Gaby pidió cambiar la presentación y la foto", o genérico si no se sabe qué. */
export function requestTitle(name: string, changes: readonly string[]) {
  return changes.length ? `${name} pidió cambiar ${joinEs(changes)}` : `${name} pidió un cambio en su perfil`;
}
