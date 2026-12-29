import { SIN_PERMISO, type Equipo } from '@/lib/equipo/acceso';
import { UserFacingError } from '@/lib/errors';

/** Las claves nacen con su pantalla (N2). Se comparan como texto: hasta entonces, cerrado para todos. */
export function puedeNomina(e: Equipo, que: 'ver' | 'editar'): void {
  const p = e.permissions as ReadonlySet<string>;
  if (!p.has('nomina.ver') || (que === 'editar' && !p.has('nomina.editar'))) throw new UserFacingError(SIN_PERMISO);
}
