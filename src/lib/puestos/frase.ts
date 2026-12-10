import { partesDe } from '@/components/shell/nav-items';
import { DEFAULT_ROLE_TEMPLATES, type PermissionKey } from '@/lib/permissions/catalog';
import { joinEs } from '@/lib/text';
import { FRASE_DE_FABRICA, esPuestoDeSiempre } from './nombres';

/*
 * Lo que dice un puesto en sus tarjetas y hojas («puesto») y en el filtro de Permisos («filtro») (spec del panel,
 * sección 9, «Su puesto» y «En el resto de Permisos»; dibujo `frase7`, p7-puesto.js:19-23). Sin base: lo usa el navegador.
 */

/** Solo los tres: su plantilla es igual (como conjunto) a DEFAULT_ROLE_TEMPLATES[clave]. */
export function esDeFabrica(clave: string, permisos: Iterable<PermissionKey>): boolean {
  if (!esPuestoDeSiempre(clave)) return false;
  const tiene = new Set(permisos);
  const fabrica = new Set(DEFAULT_ROLE_TEMPLATES[clave]);
  return tiene.size === fabrica.size && [...fabrica].every((k) => tiene.has(k));
}

/**
 * Las partes de `partesDe` (3d, 3.2) sin «Inicio» ni «Cuenta», que tienen todos. Con las que todavía no tienen pantalla
 * (`conPendientes`): así la frase no cambia según qué plan esté unido, y es la del dibujo (`partes7`)
 * (duda nueva: «las partes que ve» cuentan Clases y Alumnas aunque su pantalla aún no esté unida; recomendado, sí).
 */
export function partesSinInicioNiCuenta(permisos: ReadonlySet<PermissionKey>): string[] {
  return partesDe(permisos, { conPendientes: true })
    .filter((p) => p.parte !== 'inicio' && p.parte !== 'cuenta')
    .map((p) => p.etiqueta);
}

const cuantos = (n: number) => `${n} ${n === 1 ? 'permiso' : 'permisos'}`;

/**
 * De fábrica: FRASE_DE_FABRICA[donde][clave]. Si no: las partes unidas con «, » y « y » («Clases, Alumnas y Ajustes»);
 * en 'puesto' además « · N permisos» («Ajustes · 3 permisos»); sin partes, «N permisos» («1 permiso»).
 */
export function fraseDePuesto(p: { clave: string; permisos: readonly PermissionKey[] }, donde: 'puesto' | 'filtro'): string {
  if (esPuestoDeSiempre(p.clave) && esDeFabrica(p.clave, p.permisos)) return FRASE_DE_FABRICA[donde][p.clave];
  const permisos = new Set(p.permisos);
  const partes = partesSinInicioNiCuenta(permisos);
  if (partes.length === 0) return cuantos(permisos.size);
  return donde === 'puesto' ? `${joinEs(partes)} · ${cuantos(permisos.size)}` : joinEs(partes);
}
