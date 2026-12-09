/** `aria-describedby` de un campo: los ids que van, en el orden en que se deben leer; sin ninguno, undefined. */
export function describedBy(...ids: (string | false | null | undefined)[]): string | undefined {
  return ids.filter(Boolean).join(' ') || undefined;
}
