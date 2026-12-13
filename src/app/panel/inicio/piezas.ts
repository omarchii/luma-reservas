import type { Quien } from '@/lib/equipo/inicio/saludo';
import type { PermissionKey } from '@/lib/permissions/catalog';

/**
 * Qué piezas del Inicio salen, por permiso y no por puesto (spec del panel, parte 2, sección 5). Con `clases.ver_todas`,
 * el del estudio; solo con `clases.ver_propias`, el de la coach (sin números ni lo último). A quien no ve clases y sí
 * alumnas le salen el seguimiento, los números y lo último: cada renglón de esas piezas pide además su permiso. «Te
 * esperan» y «Hacer algo» no están aquí: salen siempre y cada tarjeta o botón pide el suyo.
 */
export function piezasDe(quien: Quien, permisos: ReadonlySet<PermissionKey>) {
  const conClases = quien !== 'otro';
  const conAlumnas = permisos.has('alumnas.ver');
  const delEstudio = quien === 'estudio' || (quien === 'otro' && conAlumnas);
  return { celebrar: conClases, clases: conClases, seguimiento: conAlumnas, numeros: delEstudio, ultimo: delEstudio, semana: quien === 'coach' };
}
