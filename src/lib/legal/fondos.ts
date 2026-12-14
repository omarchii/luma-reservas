import { z } from 'zod';
import { marcaDe } from '@/lib/ajustes/marca';
import type { LegalDocument } from './texts';

/*
 * Los cambios de fondo de Términos y Privacidad (bloque 6, D-50): cuál fue, desde cuándo vale y qué partes cambiaron.
 * La alumna los acepta al entrar (`src/lib/alumna/textos-pendientes.ts`). Funciones puras.
 */

export const fondoSchema = z.object({
  documento: z.enum(['terminos', 'privacidad']),
  /** La versión compartida de Términos y Privacidad que dejó este cambio. */
  version: z.string().min(1).max(40),
  /** Desde cuándo vale (día de Cancún): «Vale desde el 8 de diciembre». */
  desde: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  /** Los títulos de las partes que cambiaron («Introducción» si fue la introducción). Vacío si solo se quitaron partes. */
  cambiaron: z.array(z.string().max(120)).max(31),
  /**
   * Qué más hizo el cambio, para la tarjeta sin partes que nombrar (bloque 14, C3): `quito` si quitó secciones o la
   * introducción; `orden`, si no quitó nada pero cambió el orden de las secciones. Los de antes del 2026-12-13 no lo traen.
   */
  forma: z.enum(['quito', 'orden']).optional(),
});
export type Fondo = z.output<typeof fondoSchema>;

/** Cuántos cambios de fondo se guardan: al pasar, se quitan los más viejos. */
export const MAX_FONDOS = 100;
export const INTRODUCCION = 'Introducción';

type Contenido = Pick<LegalDocument, 'intro' | 'secciones'>;

/** Cada sección con su llave: el título y su lugar entre las del mismo título (el esquema deja repetir títulos). */
function porLlave(secciones: Contenido['secciones']): [string, Contenido['secciones'][number]][] {
  const vistas = new Map<string, number>();
  return secciones.map((s) => {
    const n = vistas.get(s.titulo) ?? 0;
    vistas.set(s.titulo, n + 1);
    return [JSON.stringify([s.titulo, n]), s];
  });
}

/**
 * Las partes que cambiaron de `base` a `nuevo`: «Introducción» si cambió, y las secciones nuevas o con otro contenido,
 * en el orden de `nuevo` (por su título; dos con el mismo título se comparan por su lugar entre las de ese título). Las
 * que se quitaron no cuentan (decidido por el usuario el 2026-12-08), tampoco la introducción: la tarjeta nombra solo lo
 * que la alumna puede leer en el texto nuevo.
 */
export function partesQueCambiaron(base: Contenido, nuevo: Contenido): string[] {
  const antes = new Map(porLlave(base.secciones).map(([k, s]) => [k, marcaDe(s.bloques)]));
  const partes = nuevo.intro && base.intro !== nuevo.intro ? [INTRODUCCION] : [];
  for (const [k, s] of porLlave(nuevo.secciones)) if (antes.get(k) !== marcaDe(s.bloques)) partes.push(s.titulo);
  return [...new Set(partes)];
}

/**
 * Lo que `partesQueCambiaron` no nombra (bloque 14, C3): `quito` si de `base` a `nuevo` se quitó una sección o la
 * introducción; `orden` si no se quitó nada pero las secciones que siguen cambiaron de orden; si no, nada.
 */
export function formaDelCambio(base: Contenido, nuevo: Contenido): 'quito' | 'orden' | undefined {
  const antes = porLlave(base.secciones).map(([k]) => k);
  const ahora = porLlave(nuevo.secciones).map(([k]) => k);
  const siguen = new Set(ahora);
  if ((base.intro && !nuevo.intro) || antes.some((k) => !siguen.has(k))) return 'quito';
  const estaban = new Set(antes);
  const comunes = ahora.filter((k) => estaban.has(k));
  return comunes.some((k, i) => k !== antes[i]) ? 'orden' : undefined;
}

/** La versión de un cambio de fondo: el día de Cancún; si ya hubo uno ese día, `hoy.2`, `hoy.3`… (cada uno se acepta). */
export function siguienteVersion(actual: string, hoy: string): string {
  if (actual === hoy) return `${hoy}.2`;
  if (actual.startsWith(`${hoy}.`)) return `${hoy}.${Number(actual.slice(hoy.length + 1)) + 1}`;
  return hoy;
}

/**
 * Los cambios de fondo que vinieron después de la versión que aceptó (`aceptada`). Con la vigente, ninguno; con una que
 * no está en la lista (la de arranque, o una ya quitada por vieja), todos los que hay.
 */
export function fondosTras(fondos: readonly Fondo[], aceptada: string, vigente: string): Fondo[] {
  if (aceptada === vigente) return [];
  const i = fondos.findIndex((f) => f.version === aceptada);
  return fondos.slice(i + 1);
}
