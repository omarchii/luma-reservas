import type { EnTexto } from '@/lib/legal/reglas-en-textos';
import { hrefEnTextos } from '@/lib/panel/textos-ajuste';

/*
 * Cómo avisa una hoja de Ajustes que los textos legales dicen otro número, y su botón a esa sección (spec del panel,
 * sección 9: «Los Términos dicen "6 horas"» con un botón a esa sección de Textos legales). La dirección es la de C6
 * (`hrefEnTextos`). La escribe C5; la usa también C4 (la vigencia de un paquete). Puro: lo usa el navegador
 * (`reglas-en-textos.ts` lee la base: de él, solo el tipo).
 */

/** Quién lo dice y el botón que lo abre. Solo Términos y Privacidad dicen reglas (`DocumentoConReglas`). */
export const NOMBRE_DOCUMENTO: Readonly<Record<EnTexto['documento'], { dice: string; abrir: string }>> = {
  terminos: { dice: 'Los Términos dicen', abrir: 'Abrir los Términos' },
  privacidad: { dice: 'El Aviso de privacidad dice', abrir: 'Abrir el Aviso de privacidad' },
};

/** «Los Términos dicen "hasta 6 horas antes"» (`dice` es el pedazo tal cual). */
export const dicenLosTextos = (e: EnTexto) => `${NOMBRE_DOCUMENTO[e.documento].dice} "${e.dice}"`;

/**
 * La hoja de Políticas «Los Términos dicen otra cosa» (grupo F, `e3-guardado`): su título y su renglón, con comillas
 * angulares («Dicen «hasta 6 horas antes».»). El primer lugar que dice otro número (un renglón en celular).
 */
const OTRA_COSA: Readonly<Record<EnTexto['documento'], { titulo: string; dice: string }>> = {
  terminos: { titulo: 'Los Términos dicen otra cosa', dice: 'Dicen' },
  privacidad: { titulo: 'El Aviso de privacidad dice otra cosa', dice: 'Dice' },
};
export function dicenOtraCosa(es: readonly EnTexto[]): { titulo: string; renglon: string } | null {
  const e = es[0];
  return e ? { titulo: OTRA_COSA[e.documento].titulo, renglon: `${OTRA_COSA[e.documento].dice} «${e.dice}».` } : null;
}

/** El botón de la hoja: al primer lugar que dice otro número (si son varios, están en el mismo documento). */
export function ligaDeEnTextos(es: readonly EnTexto[]): { href: string; texto: string } | null {
  const e = es[0];
  return e ? { href: hrefEnTextos({ documento: e.documento, seccion: e.seccion }), texto: NOMBRE_DOCUMENTO[e.documento].abrir } : null;
}

/**
 * ¿Sale «Los Términos dicen otra cosa»? Cuando existe Ajustes › Textos legales (`existe`, el de su renglón; decisión del
 * usuario, 2026-12-11) o, solo en pruebas, con `?terminos=1` (`forzada`); y siempre que la persona pueda abrirlos
 * (`textos.editar`): sin el permiso, «Abrir los Términos» daría «No tienes acceso», así que va el «Listo · Deshacer».
 * La usan Políticas y Paquetes (la vigencia de un paquete; revisión de la rama E6, Importante 1).
 */
export function saleHojaDeTerminos(permisos: ReadonlySet<string>, o: { existe: boolean; forzada: boolean }): boolean {
  return permisos.has('textos.editar') && (o.existe || o.forzada);
}
