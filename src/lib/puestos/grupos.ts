import type { PermissionKey } from '@/lib/permissions/catalog';
import type { PermissionGroup } from '@/lib/permissions/groups';

// Sin base: lo usan las pantallas (cliente) de Permisos, la página del puesto y la cuenta de una persona.

/** «N de M» de un grupo: cuántos de sus permisos están prendidos y cuántos trae (p3-linea.js:334). */
export function cuentaDeGrupo(grupo: PermissionGroup, prendidos: ReadonlySet<PermissionKey>): { prendidos: number; total: number } {
  return { prendidos: grupo.items.filter((i) => prendidos.has(i.key)).length, total: grupo.items.length };
}

/** «3 de 9», como lo escribe el dibujo. */
export function textoDeCuenta(c: { prendidos: number; total: number }): string {
  return `${c.prendidos} de ${c.total}`;
}
