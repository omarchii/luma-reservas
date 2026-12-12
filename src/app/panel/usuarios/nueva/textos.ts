import { conDetalle } from '@/lib/panel/ajustes-comun';
import type { PermissionKey } from '@/lib/permissions/catalog';
import type { PermissionGroup } from '@/lib/permissions/groups';
import { cuentaDeGrupo } from '@/lib/puestos/grupos';
import { resetLinkDurationText } from '@/lib/reset-link-duration';

/* Agregar persona (spec del panel, parte 1, sección 9, «Agregar persona»; bloque 5, `invitarH`; bloque 7, `invitar7`). Sin React ni base. */

/** Un puesto que se ofrece, con su plantilla de hoy (para «Al empezar va a poder» y la frase de su tarjeta). */
export type PuestoParaInvitar = { clave: string; nombre: string; permisos: PermissionKey[] };

export const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const FALTA_NOMBRE = 'Escribe su nombre.';
export const FALTA_AL_CORREO = 'A este correo le falta algo. Debe verse como nombre@correo.com.';
export const NO_SE_PUDO_MANDAR = 'No se pudo mandar la invitación. Revisa tu internet y vuelve a intentar.';
/** Si no queda ninguna ficha sin cuenta, por qué la lista solo trae «Todavía no tiene ficha». */
export const SIN_FICHAS_LIBRES = 'Todas las fichas del equipo ya están ligadas a una cuenta. Puedes agregar su ficha en Equipo y elegirla después.';

/** Con cuatro puestos o más, las tarjetas van chicas (decisión 26; bloque 7, `invitar7`). */
export const conTarjetasChicas = (cuantos: number) => cuantos > 3;

/** El puesto que llega elegido: el de `?puesto=` si existe; si no, Coach (como el dibujo); si no hubiera Coach, el primero. */
export function puestoInicial(param: string | string[] | undefined, puestos: readonly { clave: string }[]): string | null {
  if (typeof param === 'string' && puestos.some((p) => p.clave === param)) return param;
  return puestos.find((p) => p.clave === 'coach')?.clave ?? puestos[0]?.clave ?? null;
}

/** «Al empezar va a poder»: cada grupo con cuántos trae ese puesto, y el total. */
export function resumenAlEmpezar(
  grupos: readonly PermissionGroup[],
  permisos: readonly PermissionKey[],
): { total: number; filas: { id: string; titulo: string; n: number; de: number }[] } {
  const on = new Set<PermissionKey>(permisos);
  const filas = grupos.map((g) => {
    const { prendidos, total } = cuentaDeGrupo(g, on);
    return { id: g.id, titulo: g.title, n: prendidos, de: total };
  });
  return { total: filas.reduce((s, f) => s + f.n, 0), filas };
}

export const tituloAlEmpezar = (nombre: string, total: number) => `${nombre} · ${total} ${total === 1 ? 'permiso' : 'permisos'}`;

/** El error que no es de un campo: el del servidor si dice qué pasó; si no (o sin internet, `null`), el de esta pantalla. */
export function textoDeFalloInvitar(r: { message: string } | null): string {
  return r && conDetalle(r.message) ? r.message : NO_SE_PUDO_MANDAR;
}

/**
 * El aviso al terminar. La cuenta ya se creó: si el correo no salió, dice qué falta, con su nombre (puede salir ya en otra
 * pantalla). Dos renglones en celular: «La invitación de Sofi no salió. Mándala otra vez desde su cuenta.» (ELECCIONES-P10,
 * «No salió la invitación»; MAPA §7).
 */
export function avisoDeInvitacion({ nombre, correo, salio }: { nombre: string; correo: string; salio: boolean }): string {
  return salio
    ? `Invitación enviada a ${correo.trim()}. El enlace le sirve ${resetLinkDurationText()}.`
    : `La invitación de ${nombre.trim()} no salió. Mándala otra vez desde su cuenta.`;
}
