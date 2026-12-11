import type { DbOrTx } from '@/db';
import { loadStudioContact, type StudioContact } from '@/lib/alumna/contacto';
import { studioInstant } from '@/lib/booking/time';
import { longDate } from '@/lib/dates';
import { getLegalTexts, type LegalDocument } from '@/lib/legal/texts';

/*
 * Términos y privacidad (`/cuenta/politicas`). Abre también sin cuenta y con la primera vez a medias: la
 * casilla de Tus datos lleva aquí (D-62). Con cuenta, desde el menú.
 */

export type PoliticasTab = 'terminos' | 'privacidad';

/** `?ver=privacidad` abre Privacidad; cualquier otra cosa, Términos. */
export function politicasTab(ver: string | string[] | undefined): PoliticasTab {
  return ver === 'privacidad' ? 'privacidad' : 'terminos';
}

export type PoliticaDoc = LegalDocument & { /** «31 de octubre de 2026». */ actualizadoTexto: string };

export async function loadPoliticas(db: DbOrTx): Promise<{ terminos: PoliticaDoc; privacidad: PoliticaDoc; contacto: StudioContact }> {
  const [textos, contacto] = await Promise.all([getLegalTexts(db), loadStudioContact(db)]);
  // A mediodía de Cancún: el día no se corre por la zona horaria.
  const doc = (d: LegalDocument): PoliticaDoc => ({ ...d, actualizadoTexto: longDate(studioInstant(d.actualizado, '12:00')) });
  return { terminos: doc(textos.terminos), privacidad: doc(textos.privacidad), contacto };
}

/** El id de una sección, para el índice de computadora: «Política de Cancelación» → «politica-de-cancelacion». */
export function anclaDe(titulo: string): string {
  return titulo
    .normalize('NFD')
    // Sin acentos: `\p{M}` (las marcas que deja NFD), como `src/lib/phone.ts`; sin escribir los signos combinados a mano.
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

/**
 * Los ids de todas las secciones de un texto, sin choques: el panel puede dejar dos títulos iguales (o que den lo
 * mismo sin acentos) o uno sin letras. Al repetido se le suma `-2`, `-3`…; uno vacío queda `seccion-N` (N, su lugar).
 */
export function anclasDe(titulos: string[]): string[] {
  const usados = new Set<string>();
  return titulos.map((t, i) => {
    const base = anclaDe(t) || `seccion-${i + 1}`;
    let id = base;
    for (let n = 2; usados.has(id); n++) id = `${base}-${n}`;
    usados.add(id);
    return id;
  });
}

/**
 * Las palabras antes de los dos puntos, que la página pone en negritas (spec, sección 5, 2026-12-04): al inicio de un
 * párrafo o de un punto, de 2 a 42 letras y sin punto antes. Es la regla de `neg()` del dibujo (mas-2f.js). Lo guardado
 * no lleva negritas: así el panel edita texto llano.
 */
const ETIQUETA = /^([^:.]{2,42}):\s(.+)$/;

export function etiquetaDe(texto: string): { etiqueta: string; resto: string } | null {
  const m = ETIQUETA.exec(texto);
  return m ? { etiqueta: `${m[1]}:`, resto: m[2] } : null;
}
