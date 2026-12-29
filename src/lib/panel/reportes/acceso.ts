import type { PermissionKey } from '@/lib/permissions/catalog';

/** El permiso del dato de cada parte de Reportes (spec 4b §8). De aquí lo toman sus páginas, la portada, el menú y «dónde estás». */
export const DATO_DE = { clases: 'clases.ver_todas', alumnas: 'alumnas.ver', paquetes: 'alumnas.ver' } as const satisfies Record<string, PermissionKey>;
export type ParteDeReportes = keyof typeof DATO_DE;

/** ¿Puede abrir esa parte? Pide `reportes.ver` y su dato. */
export const veReporte = (parte: ParteDeReportes, perms: ReadonlySet<PermissionKey>): boolean => perms.has('reportes.ver') && perms.has(DATO_DE[parte]);
