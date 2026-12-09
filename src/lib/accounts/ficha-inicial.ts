/**
 * «Invitar al panel» desde la ficha del equipo llega con `?ficha=<id>`: se elige sola si esa ficha todavía no tiene
 * cuenta, y su nombre llega ya escrito (lista junta, duda 9). Si no, nada elegido y el nombre vacío.
 */
export function fichaInicial(param: string | string[] | undefined, opciones: readonly { id: string; name: string }[]): { teamMemberId: string; nombre: string } {
  const o = typeof param === 'string' ? opciones.find((x) => x.id === param) : undefined;
  return o ? { teamMemberId: o.id, nombre: o.name } : { teamMemberId: '', nombre: '' };
}
