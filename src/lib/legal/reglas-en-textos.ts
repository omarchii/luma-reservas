import type { LegalDocument, LegalTexts } from './texts';

/*
 * Qué regla de reservas dicen los textos legales (decisión 8 del usuario en la spec; plan de la 2b, rama 2, decisión
 * 5). Al guardar una de estas reglas, la hoja de Políticas avisa «Los Términos dicen "6 horas"» con un botón a esa
 * sección. El texto no cambia solo: lo corrige el estudio en Textos legales.
 *
 * Se busca el número en todas las secciones del documento (el estudio les puede cambiar el nombre); `seccion` dice
 * dónde está hoy. A propósito no se buscan: «Llegadas tarde de más de 10 minutos» (la tolerancia de llegada, no es una
 * regla) ni «al menos 24 horas de anticipación» (una recomendación). «Vigencia de 30 días» y «de 45 días» (Términos ›
 * Paquetes) son la vigencia de los paquetes, que se cambia en Paquetes: la busca `vigenciaEnTextos` (decisión 5; el
 * usuario, 2026-12-07). Los números escritos con letra («seis horas») no se reconocen.
 */

export type DocumentoConReglas = 'terminos' | 'privacidad';
export type LugarDeRegla = { documento: DocumentoConReglas; seccion: string; patron: RegExp };
/** Lo que el texto sigue diciendo con otro número. `dice` es el pedazo tal cual: «hasta 6 horas antes». */
export type EnTexto = { documento: DocumentoConReglas; seccion: string; dice: string };

export const REGLAS_EN_TEXTOS: Readonly<Record<string, readonly LugarDeRegla[]>> = {
  cancelarHoras: [
    { documento: 'terminos', seccion: 'Política de Cancelación', patron: /\bhasta\s+(\d+)\s+horas?\s+antes\b/gi },
    { documento: 'terminos', seccion: 'Política de Cancelación', patron: /\bmenos\s+de\s+(\d+)\s+horas?\b/gi },
  ],
  llegaMinutosAntes: [{ documento: 'terminos', seccion: 'Reservaciones', patron: /\bllega\s+(\d+)\s+minutos?\s+antes\b/gi }],
};

type Seccion = LegalDocument['secciones'][number];

/** Lo que se lee de una sección, renglón por renglón: cada párrafo, el título de cada lista y cada punto. */
function renglonesDe(s: Seccion): string[] {
  return s.bloques.flatMap((b) => (b.tipo === 'parrafo' ? [b.texto] : b.tipo === 'lista' ? [b.titulo, ...b.items] : []));
}

/** Todo lo que se lee de una sección, junto. */
const textoDe = (s: Seccion): string => renglonesDe(s).join('\n');

/** Dónde dicen los textos esta regla con un número distinto de `valor`. Vacío si no la dicen o si ya dicen ese. */
export function enTextos(textos: LegalTexts, clave: string, valor: unknown): EnTexto[] {
  if (typeof valor !== 'number' || !Object.hasOwn(REGLAS_EN_TEXTOS, clave)) return [];
  const out: EnTexto[] = [];
  for (const lugar of REGLAS_EN_TEXTOS[clave]) {
    for (const s of textos[lugar.documento].secciones) {
      for (const m of textoDe(s).matchAll(lugar.patron)) {
        if (Number(m[1]) === valor) continue;
        if (out.some((x) => x.documento === lugar.documento && x.seccion === s.titulo && x.dice === m[0])) continue;
        out.push({ documento: lugar.documento, seccion: s.titulo, dice: m[0] });
      }
    }
  }
  return out;
}

/** Un renglón que habla de la vigencia de los paquetes. */
const DE_VIGENCIA = /\bvigencias?\b/i;
/** «de 30 días», «45 días», «de 30 dias». */
const N_DIAS = /\b(?:de\s+)?(\d+)\s+d[ií]as\b/gi;

/**
 * Dónde dicen los Términos la vigencia `antes` de un paquete que pasa a `despues` (decisión 5; el usuario, 2026-12-07,
 * «8c: Sí»): en cada párrafo, título de lista o punto que habla de «vigencia», los «N días» con N = `antes`. Vacío si
 * no cambió o si no la dicen. No mira el nombre del paquete (el estudio lo puede escribir de otra forma): si otro paquete
 * tiene la misma vigencia, avisa igual, y lo decide quien lo lee.
 */
export function vigenciaEnTextos(textos: LegalTexts, antes: number, despues: number): EnTexto[] {
  if (antes === despues) return [];
  const out: EnTexto[] = [];
  for (const s of textos.terminos.secciones) {
    for (const renglon of renglonesDe(s)) {
      if (!DE_VIGENCIA.test(renglon)) continue;
      for (const m of renglon.matchAll(N_DIAS)) {
        if (Number(m[1]) !== antes) continue;
        if (out.some((x) => x.seccion === s.titulo && x.dice === m[0])) continue;
        out.push({ documento: 'terminos', seccion: s.titulo, dice: m[0] });
      }
    }
  }
  return out;
}
