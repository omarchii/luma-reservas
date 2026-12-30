import type { PermissionKey } from '@/lib/permissions/catalog';

/** El permiso del dato de cada parte de Reportes (spec 4b §8). De aquí lo toman sus páginas, la portada, el menú y «dónde estás». */
export const DATO_DE = { clases: 'clases.ver_todas', alumnas: 'alumnas.ver', paquetes: 'alumnas.ver' } as const satisfies Record<string, PermissionKey>;
export type ParteDeReportes = keyof typeof DATO_DE;

/** ¿Puede abrir esa parte? Pide `reportes.ver` y su dato. */
export const veReporte = (parte: ParteDeReportes, perms: ReadonlySet<PermissionKey>): boolean => perms.has('reportes.ver') && perms.has(DATO_DE[parte]);

/** El botón de bajar: no sale, sale apagado o baja. */
export type BotonDeBajar = 'no' | 'apagado' | 'baja';

/** Pide `reportes.exportar` y poder abrir esa parte; «Bajar todo», las de clases y alumnas. Con «Ver como» no se baja nada. */
export function botonDeBajar(parte: ParteDeReportes | 'todo', perms: ReadonlySet<PermissionKey>, verComo: boolean): BotonDeBajar {
  const ve = parte === 'todo' ? veReporte('clases', perms) && veReporte('alumnas', perms) : veReporte(parte, perms);
  if (!ve || !perms.has('reportes.exportar')) return 'no';
  return verComo ? 'apagado' : 'baja';
}

/** También si «Ver como» ya terminó solo y no se ha vuelto a la cuenta propia: el servidor lo rechaza igual (`assertWritable`). */
export const enVerComo = (s: { viewed: unknown; viewAsEnded?: boolean }): boolean => !!s.viewed || !!s.viewAsEnded;
