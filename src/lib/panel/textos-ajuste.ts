import { studioInstant } from '@/lib/booking/time';
import { longDate } from '@/lib/dates';
import type { Documento, TextoAjuste } from '@/lib/equipo/textos';
import type { LegalBlock, LegalDocument } from '@/lib/legal/texts';

/*
 * Textos legales (spec del panel, sección 9; dibujo `legal` del bloque 3). Puro: lo usa el navegador. Lo crea C5 con la
 * dirección que usan Políticas y Paquetes; C6 suma aquí lo demás de su pantalla. De `src/lib/equipo/textos.ts` y
 * `src/lib/legal/texts.ts` solo tipos (esos archivos leen la base). Sirve para los tres documentos (bloque 14, parte D,
 * versión `1797213017-de82`).
 */
export const TEXTOS_HREF = '/panel/ajustes/textos';

/** Desde Políticas y Paquetes: «Los Términos dicen "6 horas"» lleva aquí, a esa sección (spec 9, renglón 688). */
export function hrefEnTextos(e: { documento: 'terminos' | 'privacidad'; seccion: string }): string {
  return `${TEXTOS_HREF}/${e.documento}?parte=${encodeURIComponent(e.seccion)}`;
}

export type DocRuta = 'terminos' | 'privacidad' | 'salud';
export const DOC_DE_RUTA: Readonly<Record<DocRuta, Documento>> = { terminos: 'terminos', privacidad: 'privacidad', salud: 'permisoSalud' };
export const RUTA_DE_DOC: Readonly<Record<Documento, DocRuta>> = { terminos: 'terminos', privacidad: 'privacidad', permisoSalud: 'salud' };
/** El nombre de cada texto por su dirección (el cargando lo pone antes de leer; `TITULO_DOCUMENTO` lee la base). */
export const TITULO_DE_RUTA: Readonly<Record<DocRuta, string>> = { terminos: 'Términos y condiciones', privacidad: 'Aviso de privacidad', salud: 'Permiso de salud' };
export const esDocRuta = (v: string): v is DocRuta => Object.hasOwn(DOC_DE_RUTA, v);
export const CONTACTO = '[Contacto del estudio]';
const INTRO = 'Introducción';
const CORTO = { terminos: 'Términos', privacidad: 'Privacidad' } as const;

/** La sección elegida: su posición (desde 0) o la introducción. */
export type Elegida = number | 'intro';

export const hrefSeccion = (ruta: DocRuta, e: Elegida) => `${TEXTOS_HREF}/${ruta}?seccion=${e === 'intro' ? 'intro' : e + 1}`;

/** `?seccion=2` (la segunda), `?seccion=intro` o `?parte=<título>`; lo que no existe, ninguna. */
export function elegidaDe(q: { seccion?: string; parte?: string }, t: { secciones: readonly { titulo: string }[] }): Elegida | null {
  if (q.seccion === 'intro' || q.parte === INTRO) return 'intro';
  if (q.parte) {
    const i = t.secciones.findIndex((s) => s.titulo === q.parte);
    return i >= 0 ? i : null;
  }
  const n = Number(q.seccion);
  return Number.isInteger(n) && n >= 1 && n <= t.secciones.length ? n - 1 : null;
}

export const etiquetaSeccion = (documento: 'terminos' | 'privacidad', e: Elegida) => `${CORTO[documento]} · ${e === 'intro' ? 'introducción' : `sección ${e + 1}`}`;

/**
 * El texto llano de una sección (decisión A del usuario, 2026-12-13): cada párrafo en su renglón; los puntos de una lista
 * empiezan con «• »; el renglón pegado arriba de los puntos es el título de la lista; un renglón vacío separa los bloques;
 * `[Contacto del estudio]` es el bloque del contacto (lo llena «Datos del estudio»).
 */
export function aTexto(bloques: readonly LegalBlock[]): string {
  return bloques
    .map((b) => {
      if (b.tipo === 'parrafo') return b.texto;
      if (b.tipo === 'lista') return [...(b.titulo ? [b.titulo] : []), ...b.items.map((i) => `• ${i}`)].join('\n');
      return CONTACTO;
    })
    .join('\n\n');
}

/** Lo que se ve en la caja: sin el bloque del contacto (el dibujo no lo enseña; `contenidoCon` lo vuelve a poner). */
export const sinContacto = (texto: string) =>
  texto
    .split('\n\n')
    .filter((b) => b !== CONTACTO)
    .join('\n\n');

const PUNTO = /^[•*-](\s|$)/;

export function deTexto(texto: string): LegalBlock[] {
  const out: LegalBlock[] = [];
  for (const bloque of texto.replace(/\r\n?/g, '\n').split(/\n[ \t]*\n/)) {
    let sueltos: string[] = [];
    let lista: Extract<LegalBlock, { tipo: 'lista' }> | null = null;
    const soltar = () => {
      for (const t of sueltos) out.push({ tipo: 'parrafo', texto: t });
      sueltos = [];
    };
    for (const crudo of bloque.split('\n')) {
      const renglon = crudo.trim();
      if (!renglon) continue;
      if (renglon === CONTACTO) {
        soltar();
        lista = null;
        out.push({ tipo: 'contacto' });
      } else if (PUNTO.test(renglon)) {
        if (!lista || sueltos.length) {
          const titulo = sueltos.pop() ?? '';
          soltar();
          lista = { tipo: 'lista', titulo, items: [] };
          out.push(lista);
        }
        lista.items.push(renglon.replace(PUNTO, '').trim());
      } else {
        sueltos.push(renglon);
      }
    }
    soltar();
  }
  return out;
}

const fecha = (dia: string) => longDate(studioInstant(dia, '12:00'));

/**
 * El renglón de cada tarjeta (`LG`, p3-linea.js:262). El permiso de salud no guarda fecha: la da su versión cuando es de un
 * día (la de un cambio de fondo, `siguienteVersion`); la de arranque es de un mes y va sin fecha.
 */
export function resumenDoc(t: TextoAjuste): string {
  if (t.documento === 'permisoSalud') {
    const largo = /[.!?]\s+\S/.test(t.texto.trim()) ? 'Un párrafo' : 'Una frase';
    const dia = /^\d{4}-\d{2}-\d{2}/.exec(t.version)?.[0];
    return dia ? `${largo} · ${fecha(dia)}` : largo;
  }
  return `${t.secciones.length} secciones · ${fecha(t.actualizado)}`;
}

export type Contenido = { intro: string; secciones: LegalDocument['secciones'] } | { texto: string };

/** El contacto de la sección vuelve a su lugar (contado desde el final) si lo escrito no lo trae. */
function conSuContacto(antes: readonly LegalBlock[], nuevos: LegalBlock[]): LegalBlock[] {
  const j = antes.findIndex((b) => b.tipo === 'contacto');
  if (j < 0 || nuevos.some((b) => b.tipo === 'contacto')) return nuevos;
  const donde = Math.max(0, nuevos.length - (antes.length - j - 1));
  return [...nuevos.slice(0, donde), { tipo: 'contacto' }, ...nuevos.slice(donde)];
}

/** Lo que se manda a `guardarTextoAction`: el documento entero, con la sección elegida cambiada. */
export function contenidoCon(t: TextoAjuste, e: Elegida | null, titulo: string, cuerpo: string): Contenido {
  if (t.documento === 'permisoSalud') return { texto: cuerpo.trim() };
  return {
    intro: e === 'intro' ? cuerpo.trim() : t.intro,
    secciones: t.secciones.map((s, i) => (i === e ? { titulo: titulo.trim(), bloques: conSuContacto(s.bloques, deTexto(cuerpo)) } : s)),
  };
}

export function hayCambios(t: TextoAjuste, e: Elegida | null, titulo: string, cuerpo: string): boolean {
  const antes = t.documento === 'permisoSalud' ? { texto: t.texto } : { intro: t.intro, secciones: t.secciones };
  return JSON.stringify(contenidoCon(t, e, titulo, cuerpo)) !== JSON.stringify(antes);
}

/**
 * El «Listo» de cada caso (bloque 14, parte D: `D14D[…].al` y `.fo`). El del permiso de salud no cuenta alumnas: «Les
 * avisamos en su app.» (el aviso va a la campana de quien lo dio).
 */
export function textoListo(documento: Documento, tipo: 'correccion' | 'fondo'): string {
  if (documento === 'permisoSalud') return tipo === 'fondo' ? 'Listo. Les avisamos en su app.' : 'Listo. El Permiso de salud ya está al día.';
  if (documento === 'terminos') return tipo === 'fondo' ? 'Listo. Se les pedirá aceptarlos al entrar.' : 'Listo. Los Términos ya están al día.';
  return tipo === 'fondo' ? 'Listo. Se les pedirá aceptarlo al entrar.' : 'Listo. El Aviso de privacidad ya está al día.';
}

/**
 * ¿A qué campo del editor toca el error del servidor? `UserFacingError` trae el camino de lo que falló
 * (`contenido.secciones.1.titulo`, `contenido.secciones.1.bloques.0.items.2`, `contenido.intro`, `contenido.texto`): el
 * título de la sección o la caja del texto. Lo demás (sin camino, «Revisa los datos.») va abajo, con el triángulo.
 */
export function campoDelError(camino: string | undefined): 'titulo' | 'texto' | null {
  if (!camino || !camino.startsWith('contenido')) return null;
  const partes = camino.split('.');
  if (partes.at(-1) === 'titulo' && partes.includes('secciones') && !partes.includes('bloques')) return 'titulo';
  if (partes.includes('bloques') || partes.at(-1) === 'intro' || camino === 'contenido.texto') return 'texto';
  return null;
}

/** La cuenta de «Es un cambio de fondo» (Términos y Privacidad; `CTA14D`). `null`: no llegó. Sin punto: el renglón de celular lo pone. */
export function fraseCuenta(alumnas: number | null): string {
  if (alumnas === null) return 'Se les pide aceptarlo al entrar';
  if (alumnas === 0) return 'Hoy no hay alumnas a quienes pedírselo';
  return alumnas === 1 ? 'Se le pedirá aceptarlo a 1 alumna' : `Se les pedirá aceptarlo a ${alumnas} alumnas`;
}
